import React, { useEffect, useRef, useState } from 'react';
import { Radio, Users, Send, Sparkles, Calendar, Trash2, Plus, X, Heart } from 'lucide-react';
import { CATEGORIES, GENERATED_MEDIA, type LiveChatMessage, type LiveStreamItem, type UserProfile } from '../types';
import { formatCount, formatCurrency, makeId, safeUrl } from '../lib/format';
import {
  addEarningsEntry,
  createLiveStream,
  fetchLiveMessages,
  sendLiveMessage,
  updateLiveStream,
} from '../lib/dataService';

interface LiveStreamHubProps {
  streams: LiveStreamItem[];
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const LiveStreamHub: React.FC<LiveStreamHubProps> = ({
  streams,
  currentUser,
  onRequireAuth,
  onRefresh,
  onToast,
}) => {
  const [selected, setSelected] = useState<LiveStreamItem | null>(streams[0] || null);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [superAmt, setSuperAmt] = useState(0);
  const [wsViewers, setWsViewers] = useState<number | null>(null);
  const [bursts, setBursts] = useState<{ id: string; emoji: string }[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('Music');
  const [newStatus, setNewStatus] = useState<'live' | 'scheduled'>('live');

  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selected && streams[0]) setSelected(streams[0]);
  }, [streams, selected]);

  // Connect real WebSocket room + load persisted Firestore history
  useEffect(() => {
    if (!selected) return;
    void fetchLiveMessages(selected.id).then(setMessages).catch(() => setMessages([]));

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'room:join',
          roomId: selected.id,
          userId: currentUser?.uid || 'guest',
          userName: currentUser?.displayName || 'Viewer',
        }),
      );
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(String(evt.data));
        if (data.type === 'viewer:count' && data.roomId === selected.id) {
          setWsViewers(Number(data.count));
        } else if (data.type === 'chat:message' && data.roomId === selected.id && data.message) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === data.message.id)) return prev;
            return [...prev, data.message];
          });
        } else if (data.type === 'reaction:burst' && data.roomId === selected.id) {
          const item = { id: data.id || makeId('b'), emoji: data.emoji };
          setBursts((prev) => [...prev.slice(-6), item]);
          window.setTimeout(() => {
            setBursts((prev) => prev.filter((b) => b.id !== item.id));
          }, 1600);
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [selected?.id, currentUser?.uid, currentUser?.displayName]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = chatText.trim();
    if (!text) return;

    const msgId = makeId('lmsg');
    const isSuper = superAmt > 0;
    try {
      if (isSuper) {
        const resp = await fetch('/api/payments/create-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: superAmt,
            currency: 'USD',
            provider: 'stripe',
            purpose: 'super_chat',
            referenceId: selected.creatorId,
          }),
        });
        const intent = await resp.json();
        await addEarningsEntry({
          id: makeId('earn'),
          creatorId: selected.creatorId,
          source: 'super_chat',
          grossAmount: superAmt,
          platformSharePct: 30,
          creatorAmount: Number((superAmt * 0.7).toFixed(2)),
          status: 'pending',
          description: `Super Chat from ${currentUser.displayName} (${intent.receiptId})`,
        });
      }

      const payload: Omit<LiveChatMessage, 'createdAt'> = {
        id: msgId,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderAvatar: currentUser.photoURL || '',
        text,
        isSuperChat: isSuper,
        amount: superAmt,
        currency: 'USD',
      };
      await sendLiveMessage(selected.id, payload);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'chat:send', ...payload }));
      }
      setMessages((prev) => (prev.some((m) => m.id === msgId) ? prev : [...prev, { ...payload, createdAt: Date.now() }]));
      setChatText('');
      setSuperAmt(0);
    } catch {
      onToast('Could not send live chat message.');
    }
  };

  const sendReaction = (emoji: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reaction:send', emoji }));
    }
  };

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!newTitle.trim()) return;
    try {
      const stream: Omit<LiveStreamItem, 'createdAt'> = {
        id: makeId('live'),
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        creatorAvatar: currentUser.photoURL || GENERATED_MEDIA.avatarMain,
        title: newTitle.trim().slice(0, 140),
        description: newDesc.trim().slice(0, 1000),
        thumbnailUrl: GENERATED_MEDIA.musicLive,
        category: newCategory,
        status: newStatus,
        viewerCount: newStatus === 'live' ? 1 : 0,
        peakViewers: newStatus === 'live' ? 1 : 0,
        likeCount: 0,
      };
      await createLiveStream(stream);
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      onRefresh();
      setSelected({ ...stream, createdAt: Date.now() });
      onToast(newStatus === 'live' ? 'Broadcast is now live!' : 'Live event scheduled.');
    } catch {
      onToast('Could not create live stream.');
    }
  };

  const handleEndStream = async () => {
    if (!selected || !currentUser || currentUser.uid !== selected.creatorId) return;
    try {
      await updateLiveStream(selected.id, { status: 'ended' });
      onRefresh();
      setSelected({ ...selected, status: 'ended' });
      onToast('Stream ended. Replay ready.');
    } catch {
      onToast('Could not end stream.');
    }
  };

  return (
    <div className="max-w-[1480px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold font-display">Live Streams</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Real-time WebSocket chat, Super Chat support, and scheduled creator events.</p>
        </div>
        <button
          type="button"
          onClick={() => (currentUser ? setCreateOpen(true) : onRequireAuth())}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]"
        >
          <Plus className="w-4 h-4" />
          Go live / Schedule
        </button>
      </div>

      {!selected ? (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-16 text-center space-y-3">
          <Radio className="w-10 h-10 mx-auto text-zinc-400" />
          <p className="text-sm text-zinc-500">No live broadcasts yet. Start one or load the sample catalog.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
              {safeUrl(selected.thumbnailUrl) && (
                <img src={safeUrl(selected.thumbnailUrl)} alt={selected.title} referrerPolicy="no-referrer" className="w-full h-full object-cover brightness-80" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                {selected.status === 'live' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E11D48] text-white text-xs font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/70 text-white text-xs">
                    <Calendar className="w-3.5 h-3.5" /> {selected.status === 'scheduled' ? 'Scheduled' : 'Replay'}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-black/70 text-white text-xs font-mono tabular-nums">
                  <Users className="w-3.5 h-3.5" /> {formatCount(selected.viewerCount + (wsViewers || 0))} watching
                </span>
              </div>

              {/* Floating live reactions */}
              <div className="pointer-events-none absolute right-4 bottom-16 flex flex-col items-end gap-1">
                {bursts.map((b) => (
                  <span key={b.id} className="text-2xl animate-bounce">{b.emoji}</span>
                ))}
              </div>

              <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                {['🔥', '❤️', '👏', '🎵'].map((e) => (
                  <button key={e} type="button" onClick={() => sendReaction(e)} className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-base">
                    {e}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-xl font-semibold font-display">{selected.title}</h2>
                <p className="text-xs text-zinc-500">
                  {selected.creatorName} · {selected.category} · Peak {formatCount(selected.peakViewers)} viewers
                </p>
                {selected.description && <p className="text-sm text-zinc-600 dark:text-zinc-300 pt-1">{selected.description}</p>}
              </div>
              {currentUser?.uid === selected.creatorId && selected.status === 'live' && (
                <button type="button" onClick={handleEndStream} className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 text-xs font-medium hover:bg-rose-500/10">
                  End broadcast
                </button>
              )}
            </div>

            {streams.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {streams.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelected(s)}
                    className={`text-left p-2.5 rounded-xl border transition-colors ${selected.id === s.id ? 'border-[#E11D48] bg-rose-500/5' : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'}`}
                  >
                    <p className="text-sm font-medium line-clamp-1">{s.title}</p>
                    <p className="text-xs text-zinc-500 mt-0.5 capitalize">{s.creatorName} · {s.status}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Chat Panel */}
          <div className="lg:col-span-4 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl flex flex-col h-[560px]">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-semibold">Live chat</span>
              <span className="text-xs text-zinc-500 font-mono tabular-nums">{messages.length} msgs</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <p className="text-xs text-zinc-500 text-center py-10">Say hello to kick off the stream chat.</p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`text-xs rounded-lg ${m.isSuperChat ? 'p-2.5 bg-amber-500/15 border border-amber-500/40' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#111318] dark:text-white">{m.senderName}</span>
                    {m.isSuperChat && (
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                        <Sparkles className="w-3 h-3" /> {formatCurrency(m.amount)}
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-700 dark:text-zinc-300 mt-0.5 break-words">{m.text}</p>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSend} className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-zinc-500 inline-flex items-center gap-1"><Heart className="w-3 h-3" /> Super Chat:</span>
                {[0, 5, 10, 25].map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setSuperAmt(a)}
                    className={`px-2 py-0.5 rounded font-mono ${superAmt === a ? 'bg-amber-500 text-black font-semibold' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'}`}
                  >
                    {a === 0 ? 'Off' : `$${a}`}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm focus:outline-none focus:border-[#E11D48]"
                />
                <button type="submit" className="p-2 rounded-lg bg-[#E11D48] text-white hover:bg-[#BE123C]" aria-label="Send chat message">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleGoLive} className="w-full max-w-md bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold font-display">Create live broadcast</h3>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <input required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Stream title" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
            <textarea rows={3} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Stream description" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
                {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as 'live' | 'scheduled')} className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
                <option value="live">Go live now</option>
                <option value="scheduled">Schedule event</option>
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]">
              {newStatus === 'live' ? 'Start broadcast' : 'Schedule stream'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
