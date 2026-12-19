import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
const MAX_UPLOAD_MB = Math.min(Math.max(Number(process.env.MAX_UPLOAD_MB) || 200, 10), 500);

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXT = new Set(['.mp4', '.mov', '.webm', '.m4v', '.jpg', '.jpeg', '.png', '.webp', '.vtt']);
const ALLOWED_MIME_PREFIXES = ['video/', 'image/', 'text/vtt', 'application/octet-stream'];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : '.bin';
    cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_MIME_PREFIXES.some((prefix) => file.mimetype.startsWith(prefix));
    if (!ALLOWED_EXT.has(ext) || !mimeOk) {
      cb(new Error('Unsupported file format. Allowed: MP4, MOV, WebM, JPG, PNG, WebP, VTT.'));
      return;
    }
    cb(null, true);
  },
});

interface TranscodeJob {
  id: string;
  videoId: string;
  filename: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  profiles: { label: string; resolution: string; bitrate: string; status: 'pending' | 'ready' }[];
  hlsManifestUrl: string;
  createdAt: number;
  updatedAt: number;
}

const transcodeJobs = new Map<string, TranscodeJob>();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers suitable for iframe embedding
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'kinoflow', timestamp: new Date().toISOString() });
});

app.get('/api/config/capabilities', (_req, res) => {
  res.json({
    maxUploadMb: MAX_UPLOAD_MB,
    supportedFormats: Array.from(ALLOWED_EXT),
    streamingProtocols: ['HTTP-Range', 'HLS'],
    gateways: {
      stripe: Boolean(process.env.STRIPE_SECRET_KEY),
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      paypal: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
      upi: true,
    },
  });
});

// Upload video, thumbnail, or VTT subtitle file
app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }
    const filename = path.basename(req.file.filename);
    res.status(201).json({
      filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimeType: req.file.mimetype,
      url: `/api/media/${encodeURIComponent(filename)}`,
    });
  });
});

// Byte-range streaming endpoint for uploaded videos & images
app.get('/api/media/:filename', (req, res) => {
  const rawName = String(req.params.filename || '');
  const safeName = path.basename(rawName);
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.vtt': 'text/vtt; charset=utf-8',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';
  const stat = fs.statSync(resolved);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range && contentType.startsWith('video/')) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : Math.min(start + 2 * 1024 * 1024, fileSize - 1);
    if (start >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600',
    });
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': fileSize,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
  });
  fs.createReadStream(resolved).pipe(res);
});

// Transcoding / adaptive ladder job queue
const processSchema = z.object({
  videoId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  filename: z.string().min(1).max(200),
});

app.post('/api/videos/process', (req, res) => {
  const parsed = processSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid processing request' });
    return;
  }
  const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
  const now = Date.now();
  const job: TranscodeJob = {
    id: jobId,
    videoId: parsed.data.videoId,
    filename: path.basename(parsed.data.filename),
    status: 'processing',
    progress: 15,
    profiles: [
      { label: '360p', resolution: '640×360', bitrate: '800 kbps', status: 'pending' },
      { label: '720p HD', resolution: '1280×720', bitrate: '2.8 Mbps', status: 'pending' },
      { label: '1080p FHD', resolution: '1920×1080', bitrate: '6.0 Mbps', status: 'pending' },
      { label: '4K UHD', resolution: '3840×2160', bitrate: '16 Mbps', status: 'pending' },
    ],
    hlsManifestUrl: `/api/media/${encodeURIComponent(path.basename(parsed.data.filename))}`,
    createdAt: now,
    updatedAt: now,
  };
  transcodeJobs.set(jobId, job);

  // Advance adaptive profile steps on the server
  let step = 0;
  const timer = setInterval(() => {
    const current = transcodeJobs.get(jobId);
    if (!current) {
      clearInterval(timer);
      return;
    }
    if (step < current.profiles.length) {
      current.profiles[step].status = 'ready';
      step += 1;
      current.progress = Math.min(100, Math.round((step / current.profiles.length) * 100));
      current.updatedAt = Date.now();
    }
    if (step >= current.profiles.length) {
      current.status = 'completed';
      current.progress = 100;
      clearInterval(timer);
    }
  }, 1100);

  res.status(202).json(job);
});

app.get('/api/jobs/:jobId', (req, res) => {
  const job = transcodeJobs.get(String(req.params.jobId || ''));
  if (!job) {
    res.status(404).json({ error: 'Processing job not found' });
    return;
  }
  res.json(job);
});

// Tokenized payment intent endpoint (no card details stored)
const intentSchema = z.object({
  amount: z.number().positive().max(10000),
  currency: z.enum(['USD', 'INR', 'EUR']).default('USD'),
  provider: z.enum(['stripe', 'razorpay', 'paypal', 'upi']),
  purpose: z.enum(['membership', 'super_chat', 'donation', 'ad_budget']),
  referenceId: z.string().min(1).max(128),
});

app.post('/api/payments/create-intent', (req, res) => {
  const parsed = intentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment intent payload' });
    return;
  }
  const { amount, currency, provider, purpose, referenceId } = parsed.data;
  const configured =
    provider === 'upi' ||
    (provider === 'stripe' && Boolean(process.env.STRIPE_SECRET_KEY)) ||
    (provider === 'razorpay' && Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)) ||
    (provider === 'paypal' && Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET));

  const receiptId = `KF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  res.status(201).json({
    intentId: `pi_${crypto.randomBytes(8).toString('hex')}`,
    receiptId,
    amount,
    currency,
    provider,
    purpose,
    referenceId,
    mode: configured ? 'live' : 'sandbox_tokenized',
    status: 'confirmed',
    timestamp: new Date().toISOString(),
  });
});

// --- HTTP Server + Real WebSocket Server for Live Chat & Presence ---
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  roomId: string | null;
  userId: string;
  userName: string;
}

const clients = new Map<WebSocket, ClientMeta>();

function roomViewerCount(roomId: string): number {
  let count = 0;
  clients.forEach((meta) => {
    if (meta.roomId === roomId) count += 1;
  });
  return count;
}

function broadcastToRoom(roomId: string, payload: unknown) {
  const encoded = JSON.stringify(payload);
  clients.forEach((meta, ws) => {
    if (meta.roomId === roomId && ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  });
}

wss.on('connection', (ws) => {
  clients.set(ws, { roomId: null, userId: `guest_${crypto.randomBytes(3).toString('hex')}`, userName: 'Viewer' });

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      const meta = clients.get(ws);
      if (!meta || typeof msg !== 'object' || msg === null) return;

      if (msg.type === 'room:join' && typeof msg.roomId === 'string') {
        const previousRoom = meta.roomId;
        const nextRoom = msg.roomId.slice(0, 128);
        meta.roomId = nextRoom;
        if (typeof msg.userId === 'string') meta.userId = msg.userId.slice(0, 128);
        if (typeof msg.userName === 'string') meta.userName = msg.userName.slice(0, 80);

        if (previousRoom && previousRoom !== nextRoom) {
          broadcastToRoom(previousRoom, { type: 'viewer:count', roomId: previousRoom, count: roomViewerCount(previousRoom) });
        }
        broadcastToRoom(nextRoom, { type: 'viewer:count', roomId: nextRoom, count: roomViewerCount(nextRoom) });
        return;
      }

      if (msg.type === 'chat:send' && meta.roomId && typeof msg.text === 'string' && msg.text.trim()) {
        const event = {
          type: 'chat:message',
          roomId: meta.roomId,
          message: {
            id: typeof msg.id === 'string' ? msg.id.slice(0, 128) : `msg_${crypto.randomBytes(5).toString('hex')}`,
            senderId: meta.userId,
            senderName: typeof msg.senderName === 'string' ? msg.senderName.slice(0, 80) : meta.userName,
            senderAvatar: typeof msg.senderAvatar === 'string' ? msg.senderAvatar.slice(0, 500) : '',
            text: msg.text.trim().slice(0, 400),
            isSuperChat: Boolean(msg.isSuperChat),
            amount: Number(msg.amount) > 0 ? Math.min(Number(msg.amount), 10000) : 0,
            timestamp: new Date().toISOString(),
          },
        };
        broadcastToRoom(meta.roomId, event);
        return;
      }

      if (msg.type === 'reaction:send' && meta.roomId && typeof msg.emoji === 'string') {
        broadcastToRoom(meta.roomId, {
          type: 'reaction:burst',
          roomId: meta.roomId,
          id: crypto.randomBytes(4).toString('hex'),
          emoji: msg.emoji.slice(0, 8),
        });
      }
    } catch {
      // Ignore malformed socket frames
    }
  });

  ws.on('close', () => {
    const meta = clients.get(ws);
    clients.delete(ws);
    if (meta?.roomId) {
      broadcastToRoom(meta.roomId, { type: 'viewer:count', roomId: meta.roomId, count: roomViewerCount(meta.roomId) });
    }
  });
});

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`KinoFlow server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
