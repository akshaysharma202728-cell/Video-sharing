import React, { useEffect, useState } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Bookmark,
  Music2,
  ChevronUp,
  ChevronDown,
  Flag,
  Play,
  Pause,
  Repeat,
  Plus,
  X,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CommentItem, UserProfile, VideoItem } from '../types';
import { formatCount, formatRelativeTime, makeId, safeUrl } from '../lib/format';
import { addComment, fetchComments, saveVideoInteraction, submitReport, toggleSubscription } from '../lib/dataService';

interface ShortsFeedProps {
  shorts: VideoItem[];
  currentUser: UserProfile | null;
  subscribedIds: Set<string>;
  onRequireAuth: () => void;
  onSubscriptionChange: (creatorId: string, subscribed: boolean) => void;
  onOpenRemix: (sound: string) => void;
  onToast: (msg: string) => void;
  onVideoUpdated?: (videoId: string, patch: Partial<VideoItem>) => void;
}

export const ShortsFeed: React.FC<ShortsFeedProps> = ({
  shorts,
  currentUser,
  subscribedIds,
  onRequireAuth,
  onSubscriptionChange,
  onOpenRemix,
  onToast,
  onVideoUpdated,
}) => {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [likedMap, setLikedMap] = useState<Record<string, 'like' | 'dislike' | 'none'>>({});
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate content');
  const [speed, setSpeed] = useState(1);

  const current = shorts[index];

  useEffect(() => {
    if (!current || !commentsOpen) return;
    void fetchComments(current.id).then(setComments).catch(() => setComments([]));
  }, [current, commentsOpen]);

  const go = (delta: number) => {
    setIndex((prev) => Math.max(0, Math.min(shorts.length - 1, prev + delta)));
    setCommentsOpen(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowDown') go(1);
      else if (e.key === 'ArrowUp') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!current) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] text-center p-8 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center text-zinc-500">
          <Play className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-semibold font-display">No Shorts yet</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Upload your first vertical Short or load the sample catalog from Home.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenRemix('Original Audio')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]"
        >
          <Plus className="w-4 h-4" />
          Create a Short
        </button>
      </div>
    );
  }

  const reaction = likedMap[current.id] || 'none';
  const isSub = subscribedIds.has(current.creatorId);
  const isSaved = Boolean(savedMap[current.id]);
  const videoUrl = safeUrl(current.videoUrl);

  const handleReact = async (target: 'like' | 'dislike') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = reaction === target ? 'none' : target;
    setLikedMap((m) => ({ ...m, [current.id]: next }));
    const deltaLike = (next === 'like' ? 1 : 0) - (reaction === 'like' ? 1 : 0);
    const deltaDislike = (next === 'dislike' ? 1 : 0) - (reaction === 'dislike' ? 1 : 0);
    onVideoUpdated?.(current.id, {
      likes: Math.max(0, current.likes + deltaLike),
      dislikes: Math.max(0, current.dislikes + deltaDislike),
    });
    try {
      await saveVideoInteraction(current.id, currentUser.uid, { reaction: next }, {
        videoId: current.id,
        userId: currentUser.uid,
        reaction,
        saved: isSaved,
        watchLater: false,
        progressSeconds: 0,
      });
    } catch {
      onToast('Could not save reaction right now.');
    }
  };

  const handleSave = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = !isSaved;
    setSavedMap((m) => ({ ...m, [current.id]: next }));
    try {
      await saveVideoInteraction(current.id, currentUser.uid, { saved: next });
      onToast(next ? 'Saved to library' : 'Removed from saved');
    } catch {
      onToast('Sign in with a verified email to save Shorts.');
    }
  };

  const handleSubscribe = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const next = await toggleSubscription(
        currentUser,
        { uid: current.creatorId, displayName: current.creatorName, photoURL: current.creatorAvatar },
        isSub,
      );
      onSubscriptionChange(current.creatorId, next);
      onToast(next ? `Subscribed to ${current.creatorName}` : 'Unsubscribed');
    } catch {
      onToast('Could not update subscription.');
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = commentText.trim();
    if (!text) return;
    const item: Omit<CommentItem, 'createdAt'> = {
      id: makeId('cmt'),
      authorId: currentUser.uid,
      authorName: currentUser.displayName,
      authorAvatar: currentUser.photoURL || '',
      text,
      likes: 0,
      pinned: false,
      creatorHeart: false,
    };
    try {
      await addComment(current.id, item);
      setComments((prev) => [{ ...item, createdAt: Date.now() }, ...prev]);
      setCommentText('');
      onVideoUpdated?.(current.id, { commentCount: current.commentCount + 1 });
    } catch {
      onToast('Could not post comment.');
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      await submitReport({
        id: makeId('rep'),
        reporterId: currentUser.uid,
        reporterName: currentUser.displayName,
        targetType: 'video',
        targetId: current.id,
        targetTitle: current.title,
        reason: reportReason,
        status: 'open',
      });
      setReportOpen(false);
      onToast('Report submitted for review.');
    } catch {
      onToast('Failed to submit report.');
    }
  };

  return (
    <div className="flex items-center justify-center gap-6 py-4 px-2 sm:px-6 min-h-[calc(100vh-80px)]">
      {/* Main 9:16 vertical stage */}
      <div className="relative w-full max-w-[390px] aspect-[9/16] max-h-[82vh] rounded-2xl overflow-hidden bg-black shadow-2xl border border-zinc-800/60">
        {videoUrl ? (
          <video
            src={videoUrl}
            poster={safeUrl(current.thumbnailUrl)}
            autoPlay={playing}
            loop
            muted={muted}
            playsInline
            onClick={() => setPlaying((p) => !p)}
            className="w-full h-full object-cover cursor-pointer"
          />
        ) : (
          <div className="w-full h-full relative cursor-pointer" onClick={() => setPlaying((p) => !p)}>
            {safeUrl(current.thumbnailUrl) && (
              <img
                src={safeUrl(current.thumbnailUrl)}
                alt={current.title}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-1000 ${playing ? 'scale-[1.04]' : 'scale-100'}`}
              />
            )}
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35" />

        {/* Top controls */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between text-white">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span>{index + 1} / {shorts.length}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 2 ? 1 : s === 1 ? 1.5 : 2))}
              className="px-2 py-0.5 rounded bg-black/50 hover:bg-black/70"
            >
              {speed}x
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="p-2 rounded-full bg-black/45 hover:bg-black/70"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause' : 'Play'}
              className="p-2 rounded-full bg-black/45 hover:bg-black/70"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Bottom metadata */}
        <div className="absolute bottom-4 left-4 right-16 text-white space-y-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={safeUrl(current.creatorAvatar)}
              alt={current.creatorName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-white/30 bg-zinc-800"
            />
            <span className="font-semibold text-sm truncate">{current.creatorName}</span>
            <button
              type="button"
              onClick={handleSubscribe}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isSub ? 'bg-white/20 text-white' : 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
              }`}
            >
              {isSub ? 'Following' : 'Follow'}
            </button>
          </div>
          <p className="text-sm font-medium leading-snug line-clamp-2">{current.title}</p>
          {current.description && (
            <p className="text-xs text-white/75 line-clamp-2">{current.description}</p>
          )}
          <div className="flex items-center gap-2 text-xs text-white/85">
            <Music2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{current.soundTrack || 'Original Audio · KinoFlow'}</span>
          </div>
        </div>

        {/* Right rail actions */}
        <div className="absolute right-2.5 bottom-5 flex flex-col items-center gap-4 text-white">
          <button type="button" onClick={() => handleReact('like')} className="flex flex-col items-center gap-1" aria-label="Like">
            <span className={`w-10 h-10 rounded-full flex items-center justify-center ${reaction === 'like' ? 'bg-[#E11D48]' : 'bg-black/45 hover:bg-black/70'}`}>
              <ThumbsUp className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-mono tabular-nums">{formatCount(current.likes)}</span>
          </button>
          <button type="button" onClick={() => handleReact('dislike')} className="flex flex-col items-center gap-1" aria-label="Dislike">
            <span className={`w-10 h-10 rounded-full flex items-center justify-center ${reaction === 'dislike' ? 'bg-zinc-600' : 'bg-black/45 hover:bg-black/70'}`}>
              <ThumbsDown className="w-5 h-5" />
            </span>
          </button>
          <button type="button" onClick={() => setCommentsOpen(true)} className="flex flex-col items-center gap-1" aria-label="Comments">
            <span className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-mono tabular-nums">{formatCount(current.commentCount)}</span>
          </button>
          <button type="button" onClick={handleSave} className="flex flex-col items-center gap-1" aria-label="Save">
            <span className={`w-10 h-10 rounded-full flex items-center justify-center ${isSaved ? 'bg-amber-500 text-black' : 'bg-black/45 hover:bg-black/70'}`}>
              <Bookmark className="w-5 h-5" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href);
              onToast('Short link copied to clipboard');
            }}
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center"
            aria-label="Share"
          >
            <Share2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenRemix(current.soundTrack || `Remix · ${current.creatorName}`)}
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center"
            aria-label="Remix sound"
          >
            <Repeat className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 flex items-center justify-center"
            aria-label="Report Short"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>

        {/* Comments drawer */}
        {commentsOpen && (
          <div className="absolute inset-x-0 bottom-0 h-[62%] bg-[#12141A] border-t border-zinc-800 rounded-t-2xl flex flex-col z-20 text-white">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-sm font-semibold">Comments · {comments.length}</span>
              <button type="button" onClick={() => setCommentsOpen(false)} aria-label="Close comments" className="p-1 hover:bg-zinc-800 rounded">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {comments.length === 0 && (
                <p className="text-xs text-zinc-400 text-center py-8">Be the first to comment on this Short.</p>
              )}
              {comments.map((c) => (
                <div key={c.id} className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span className="font-medium text-white">{c.authorName}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(c.createdAt)}</span>
                  </div>
                  <p className="text-sm text-zinc-200">{c.text}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleComment} className="flex items-center gap-2 p-3 border-t border-zinc-800">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#E11D48]"
              />
              <button type="submit" className="p-2 rounded-lg bg-[#E11D48] text-white hover:bg-[#BE123C]" aria-label="Send comment">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Desktop prev/next controls */}
      <div className="hidden sm:flex flex-col gap-3">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={index === 0}
          aria-label="Previous Short"
          className="w-11 h-11 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] flex items-center justify-center hover:border-[#E11D48] disabled:opacity-35 transition-colors"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={index >= shorts.length - 1}
          aria-label="Next Short"
          className="w-11 h-11 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] flex items-center justify-center hover:border-[#E11D48] disabled:opacity-35 transition-colors"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleReport} className="w-full max-w-sm bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold font-display">Report Short</h3>
              <button type="button" onClick={() => setReportOpen(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
            >
              <option>Inappropriate content</option>
              <option>Spam or misleading</option>
              <option>Copyright infringement</option>
              <option>Harassment or hate speech</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportOpen(false)} className="px-4 py-2 text-sm rounded-lg border border-zinc-300 dark:border-zinc-700">Cancel</button>
              <button type="submit" className="px-4 py-2 text-sm rounded-lg bg-[#E11D48] text-white hover:bg-[#BE123C]">Submit</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
