import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  Film,
  CheckCircle2,
  Image as ImageIcon,
  Subtitles,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';
import { CATEGORIES, GENERATED_MEDIA, type UserProfile, type VideoChapter, type VideoItem } from '../types';
import { makeId } from '../lib/format';
import { createVideoDoc, pushNotification } from '../lib/dataService';

interface UploadStudioProps {
  currentUser: UserProfile | null;
  initialKind?: 'video' | 'short';
  initialSound?: string;
  maxShortDuration?: number;
  onRequireAuth: () => void;
  onPublished: (video: VideoItem) => void;
  onToast: (msg: string) => void;
}

interface TranscodeProfile {
  label: string;
  resolution: string;
  bitrate: string;
  status: 'pending' | 'ready';
}

export const UploadStudio: React.FC<UploadStudioProps> = ({
  currentUser,
  initialKind = 'video',
  initialSound = '',
  maxShortDuration = 90,
  onRequireAuth,
  onPublished,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<'video' | 'short'>(initialKind);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('Cinematography');
  const [tagsInput, setTagsInput] = useState('');
  const [language, setLanguage] = useState('English');
  const [audience, setAudience] = useState<'all' | 'kids' | 'mature'>('all');
  const [visibility, setVisibility] = useState<'public' | 'unlisted' | 'private'>('public');
  const [ageRestricted, setAgeRestricted] = useState(false);
  const [copyrightDeclared, setCopyrightDeclared] = useState(true);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [isPremiere, setIsPremiere] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [soundTrack, setSoundTrack] = useState(initialSound);
  const [duration, setDuration] = useState(initialKind === 'short' ? 45 : 320);

  const [videoUrl, setVideoUrl] = useState('');
  const [uploadedFilename, setUploadedFilename] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialKind === 'short' ? GENERATED_MEDIA.shortSkate : GENERATED_MEDIA.heroMountain,
  );
  const [subtitleUrl, setSubtitleUrl] = useState('');

  const [chapters, setChapters] = useState<VideoChapter[]>([]);
  const [chTime, setChTime] = useState(0);
  const [chTitle, setChTitle] = useState('');

  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingProfiles, setProcessingProfiles] = useState<TranscodeProfile[]>([]);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center space-y-4">
        <UploadCloud className="w-10 h-10 mx-auto text-[#E11D48]" />
        <h1 className="text-2xl font-semibold font-display">Sign in to open Upload Studio</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Upload MP4, MOV, or WebM videos and vertical Shorts with adaptive processing, chapters, and subtitles.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const uploadFile = (file: File, target: 'video' | 'thumbnail' | 'subtitle') => {
    setUploading(true);
    setUploadProgress(5);
    const form = new FormData();
    form.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      setUploading(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          if (target === 'video') {
            setVideoUrl(data.url);
            setUploadedFilename(data.filename);
            if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
            onToast('Video uploaded. Ready to process and publish.');
          } else if (target === 'thumbnail') {
            setThumbnailUrl(data.url);
            onToast('Custom thumbnail uploaded.');
          } else {
            setSubtitleUrl(data.url);
            onToast('Subtitle track uploaded.');
          }
        } catch {
          onToast('Upload response could not be parsed.');
        }
      } else {
        onToast('Upload failed. Check file format and size.');
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      onToast('Network error during upload.');
    };
    xhr.send(form);
  };

  const pollTranscode = (videoId: string, filename: string) => {
    return new Promise<void>((resolve) => {
      fetch('/api/videos/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId, filename }),
      })
        .then((r) => r.json())
        .then((job) => {
          if (!job?.id) {
            resolve();
            return;
          }
          setProcessingProfiles(job.profiles || []);
          setProcessingProgress(job.progress || 15);
          const interval = window.setInterval(async () => {
            try {
              const jr = await fetch(`/api/jobs/${job.id}`);
              const state = await jr.json();
              setProcessingProfiles(state.profiles || []);
              setProcessingProgress(state.progress || 0);
              if (state.status === 'completed' || state.status === 'failed') {
                window.clearInterval(interval);
                resolve();
              }
            } catch {
              window.clearInterval(interval);
              resolve();
            }
          }, 900);
        })
        .catch(() => resolve());
    });
  };

  const handleAddChapter = () => {
    if (!chTitle.trim()) return;
    setChapters((prev) => [...prev, { time: Math.max(0, chTime), title: chTitle.trim() }].sort((a, b) => a.time - b.time));
    setChTitle('');
    setChTime((t) => t + 60);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 2) {
      onToast('Please enter a video title (at least 2 characters).');
      return;
    }
    if (!copyrightDeclared) {
      onToast('Please confirm the copyright declaration before publishing.');
      return;
    }
    setSubmitting(true);
    const id = makeId(kind === 'short' ? 'shrt' : 'vid');
    const tags = tagsInput
      .split(/[,\s#]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 15);

    try {
      if (uploadedFilename) {
        await pollTranscode(id, uploadedFilename);
      }
      const newVideo: Omit<VideoItem, 'createdAt' | 'updatedAt'> = {
        id,
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        creatorAvatar: currentUser.photoURL || GENERATED_MEDIA.avatarMain,
        title: title.trim().slice(0, 140),
        description: description.trim().slice(0, 2500),
        kind,
        category,
        tags,
        thumbnailUrl,
        videoUrl,
        duration: kind === 'short' ? Math.min(duration, maxShortDuration) : duration,
        visibility,
        language,
        audience,
        ageRestricted,
        copyrightDeclared,
        commentsEnabled,
        isPremiere,
        ...(scheduledAt ? { scheduledAt } : {}),
        status: 'published',
        processingProgress: 100,
        views: 0,
        likes: 0,
        dislikes: 0,
        commentCount: 0,
        watchTimeSeconds: 0,
        ...(chapters.length ? { chapters } : {}),
        ...(subtitleUrl ? { subtitles: [{ lang: 'en', label: language, url: subtitleUrl }] } : {}),
        ...(kind === 'short' && soundTrack ? { soundTrack } : {}),
      };
      await createVideoDoc(newVideo);
      await pushNotification({
        id: makeId('ntf'),
        userId: currentUser.uid,
        type: 'upload',
        title: `${kind === 'short' ? 'Short' : 'Video'} published`,
        body: `"${newVideo.title}" is now live in ${visibility} mode.`,
        linkView: kind === 'short' ? 'shorts' : 'home',
        read: false,
      });
      onToast(`${kind === 'short' ? 'Short' : 'Video'} published successfully!`);
      onPublished({ ...newVideo, createdAt: Date.now(), updatedAt: Date.now() });
    } catch {
      onToast('Publishing failed. Please verify your signed-in account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold font-display">Upload Studio</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Publish long-form videos or vertical Shorts with adaptive encoding profiles.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900">
          {(['video', 'short'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setKind(k);
                setDuration(k === 'short' ? 45 : 320);
                if (!videoUrl) {
                  setThumbnailUrl(k === 'short' ? GENERATED_MEDIA.shortSkate : GENERATED_MEDIA.heroMountain);
                }
              }}
              className={`px-4 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                kind === k ? 'bg-white dark:bg-[#12141A] text-[#111318] dark:text-white shadow-sm' : 'text-zinc-500'
              }`}
            >
              {k === 'video' ? 'Standard Video' : `Short (≤ ${maxShortDuration}s)`}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: metadata form */}
        <div className="lg:col-span-7 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) uploadFile(f, 'video');
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-[#E11D48] bg-rose-500/5'
                : 'border-zinc-300 dark:border-zinc-700 hover:border-[#E11D48]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadFile(f, 'video');
              }}
            />
            {uploading ? (
              <div className="space-y-2">
                <Loader2 className="w-6 h-6 mx-auto animate-spin text-[#E11D48]" />
                <p className="text-sm font-medium tabular-nums">Uploading {uploadProgress}%</p>
                <div className="h-1.5 w-full max-w-xs mx-auto bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-[#E11D48] transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            ) : videoUrl ? (
              <div className="flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="w-5 h-5" />
                <span>Uploaded: {uploadedFilename}</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Film className="w-7 h-7 mx-auto text-zinc-400" />
                <p className="text-sm font-medium">Drag and drop video or click to browse</p>
                <p className="text-xs text-zinc-500">MP4, MOV, or WebM · Or leave empty to publish a studio preview card</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500">Title *</label>
            <input
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your video a clear, memorable title"
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm focus:outline-none focus:border-[#E11D48]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-500">Description</label>
            <textarea
              rows={4}
              maxLength={2500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the story, gear, credits, or links..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm focus:outline-none focus:border-[#E11D48]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm"
              >
                <option>English</option>
                <option>Hindi</option>
                <option>Spanish</option>
                <option>Japanese</option>
                <option>French</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Tags / hashtags</label>
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="cinema, 4k, studio"
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Duration (seconds)</label>
              <input
                type="number"
                min={5}
                max={kind === 'short' ? maxShortDuration : 36000}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          {kind === 'short' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-500">Sound / Music Attribution</label>
              <input
                value={soundTrack}
                onChange={(e) => setSoundTrack(e.target.value)}
                placeholder="Original Audio or trending sound title"
                className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#12141A] text-sm"
              />
            </div>
          )}

          {/* Chapters */}
          {kind === 'video' && (
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3">
              <p className="text-xs font-semibold text-zinc-500">Video chapters</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={chTime}
                  onChange={(e) => setChTime(Number(e.target.value))}
                  className="w-24 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono tabular-nums"
                  placeholder="sec"
                />
                <input
                  value={chTitle}
                  onChange={(e) => setChTitle(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                  placeholder="Chapter title"
                />
                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {chapters.map((ch, idx) => (
                <div key={`${ch.time}_${idx}`} className="flex items-center justify-between text-xs py-1 border-b border-zinc-100 dark:border-zinc-800 last:border-0">
                  <span>
                    <span className="font-mono text-[#E11D48] mr-2 tabular-nums">{ch.time}s</span>
                    {ch.title}
                  </span>
                  <button type="button" onClick={() => setChapters((prev) => prev.filter((_, i) => i !== idx))} aria-label="Remove chapter">
                    <Trash2 className="w-3.5 h-3.5 text-zinc-400 hover:text-rose-500" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Thumbnail, visibility, encoding status */}
        <div className="lg:col-span-5 space-y-4">
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 space-y-3">
            <p className="text-xs font-semibold text-zinc-500">Thumbnail & Subtitles</p>
            <div className={`rounded-lg overflow-hidden bg-zinc-900 ${kind === 'short' ? 'aspect-[9/16] max-h-56 mx-auto' : 'aspect-video'}`}>
              <img src={thumbnailUrl} alt="Thumbnail preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-[#E11D48]"
              >
                <ImageIcon className="w-3.5 h-3.5" /> Custom thumbnail
              </button>
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-[#E11D48]"
              >
                <Subtitles className="w-3.5 h-3.5" /> {subtitleUrl ? 'VTT attached' : 'Upload VTT'}
              </button>
            </div>
            <input ref={thumbInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0], 'thumbnail')} />
            <input ref={subInputRef} type="file" accept=".vtt,text/vtt" className="hidden" onChange={(e) => e.target.files?.[0] && uploadFile(e.target.files[0], 'subtitle')} />
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {[GENERATED_MEDIA.heroMountain, GENERATED_MEDIA.techStudio, GENERATED_MEDIA.musicLive, GENERATED_MEDIA.cookingChef].map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setThumbnailUrl(src)}
                  className={`aspect-video rounded overflow-hidden border-2 ${thumbnailUrl === src ? 'border-[#E11D48]' : 'border-transparent'}`}
                >
                  <img src={src} alt="Preset frame" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Visibility</label>
                <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'unlisted' | 'private')} className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs">
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-zinc-500">Audience</label>
                <select value={audience} onChange={(e) => setAudience(e.target.value as 'all' | 'kids' | 'mature')} className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs">
                  <option value="all">General audience</option>
                  <option value="kids">Made for kids</option>
                  <option value="mature">18+ Mature</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Schedule publish (optional)</label>
              <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs" />
            </div>
            <div className="space-y-2 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isPremiere} onChange={(e) => setIsPremiere(e.target.checked)} className="accent-[#E11D48]" />
                Set as Premiere event
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={commentsEnabled} onChange={(e) => setCommentsEnabled(e.target.checked)} className="accent-[#E11D48]" />
                Allow comments & replies
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={ageRestricted} onChange={(e) => setAgeRestricted(e.target.checked)} className="accent-[#E11D48]" />
                Apply age restriction
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input type="checkbox" checked={copyrightDeclared} onChange={(e) => setCopyrightDeclared(e.target.checked)} className="accent-[#E11D48]" />
                I own or have rights to distribute this media
              </label>
            </div>
          </div>

          {processingProfiles.length > 0 && (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-xs font-medium">
                <span>Adaptive encoding ladder</span>
                <span className="font-mono tabular-nums">{processingProgress}%</span>
              </div>
              <div className="space-y-1">
                {processingProfiles.map((p) => (
                  <div key={p.label} className="flex items-center justify-between text-xs text-zinc-500">
                    <span className="font-mono">{p.label} · {p.bitrate}</span>
                    <span className={p.status === 'ready' ? 'text-emerald-500' : 'text-zinc-400'}>{p.status === 'ready' ? 'Ready' : 'Queued'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full py-3 rounded-xl bg-[#E11D48] text-white font-medium text-sm hover:bg-[#BE123C] disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Processing & Publishing...' : `Publish ${kind === 'short' ? 'Short' : 'Video'}`}
          </button>
        </div>
      </form>
    </div>
  );
};
