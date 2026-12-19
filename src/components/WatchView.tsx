import React, { useEffect, useState } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Bookmark,
  Clock,
  Flag,
  Heart,
  Pin,
  Trash2,
  Reply,
  Crown,
  ListPlus,
  CheckCircle2,
  X,
} from 'lucide-react';
import type {
  AdCampaign,
  CommentItem,
  PlaylistItem,
  UserProfile,
  VideoInteraction,
  VideoItem,
} from '../types';
import { VideoPlayer } from './VideoPlayer';
import { VideoCard } from './VideoCard';
import { formatCount, formatCurrency, formatDuration, formatRelativeTime, makeId, safeUrl } from '../lib/format';
import {
  addComment,
  addEarningsEntry,
  createMembership,
  deleteComment,
  fetchComments,
  getUserInteraction,
  recordVideoView,
  saveVideoInteraction,
  submitReport,
  toggleSubscription,
  updateAdCampaign,
  updateComment,
  updatePlaylist,
} from '../lib/dataService';

interface WatchViewProps {
  video: VideoItem;
  relatedVideos: VideoItem[];
  currentUser: UserProfile | null;
  playlists: PlaylistItem[];
  subscribedIds: Set<string>;
  activeAds: AdCampaign[];
  onSelectVideo: (video: VideoItem) => void;
  onSelectCreator: (creatorId: string) => void;
  onRequireAuth: () => void;
  onSubscriptionChange: (creatorId: string, subscribed: boolean) => void;
  onPlaylistsRefresh: () => void;
  onToast: (msg: string) => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  video,
  relatedVideos,
  currentUser,
  playlists,
  subscribedIds,
  activeAds,
  onSelectVideo,
  onSelectCreator,
  onRequireAuth,
  onSubscriptionChange,
  onPlaylistsRefresh,
  onToast,
}) => {
  const [theater, setTheater] = useState(false);
  const [interaction, setInteraction] = useState<VideoInteraction | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [localLikes, setLocalLikes] = useState(video.likes);
  const [localDislikes, setLocalDislikes] = useState(video.dislikes);
  const [descExpanded, setDescExpanded] = useState(false);

  // Modals
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState<'video' | 'copyright'>('video');
  const [reportReason, setReportReason] = useState('Spam or misleading');
  const [reportDetails, setReportDetails] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<'stripe' | 'razorpay' | 'paypal' | 'upi'>('stripe');
  const [donationAmt, setDonationAmt] = useState(10);
  const [busySupport, setBusySupport] = useState(false);

  const isSubscribed = subscribedIds.has(video.creatorId);
  const isCreator = currentUser?.uid === video.creatorId;
  const matchingAd = activeAds.find((a) => a.status === 'active' && (a.format === 'skippable' || a.format === 'non_skippable')) || null;

  useEffect(() => {
    setLocalLikes(video.likes);
    setLocalDislikes(video.dislikes);
    void recordVideoView(video.id);
    void fetchComments(video.id).then(setComments).catch(() => setComments([]));
    if (currentUser) {
      void getUserInteraction(video.id, currentUser.uid).then(setInteraction).catch(() => setInteraction(null));
    } else {
      setInteraction(null);
    }
  }, [video.id, video.likes, video.dislikes, currentUser]);

  const handleReact = async (target: 'like' | 'dislike') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const prev = interaction?.reaction || 'none';
    const next = prev === target ? 'none' : target;
    setLocalLikes((n) => n + (next === 'like' ? 1 : 0) - (prev === 'like' ? 1 : 0));
    setLocalDislikes((n) => n + (next === 'dislike' ? 1 : 0) - (prev === 'dislike' ? 1 : 0));
    try {
      const saved = await saveVideoInteraction(video.id, currentUser.uid, { reaction: next }, interaction);
      setInteraction(saved);
    } catch {
      onToast('Could not save reaction.');
    }
  };

  const handleToggleFlag = async (flag: 'saved' | 'watchLater') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = !(interaction?.[flag] ?? false);
    try {
      const saved = await saveVideoInteraction(video.id, currentUser.uid, { [flag]: next }, interaction);
      setInteraction(saved);
      onToast(
        flag === 'watchLater'
          ? next ? 'Added to Watch Later' : 'Removed from Watch Later'
          : next ? 'Saved to library' : 'Removed from saved',
      );
    } catch {
      onToast('Could not update library.');
    }
  };

  const handleProgress = (seconds: number) => {
    if (!currentUser) return;
    void saveVideoInteraction(video.id, currentUser.uid, { progressSeconds: Math.round(seconds) }, interaction)
      .then((res) => setInteraction(res))
      .catch(() => {});
  };

  const handleSubscribe = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const next = await toggleSubscription(
        currentUser,
        { uid: video.creatorId, displayName: video.creatorName, photoURL: video.creatorAvatar },
        isSubscribed,
      );
      onSubscriptionChange(video.creatorId, next);
      onToast(next ? `Subscribed to ${video.creatorName}` : `Unsubscribed from ${video.creatorName}`);
    } catch {
      onToast('Could not update subscription.');
    }
  };

  const handleAddComment = async (e: React.FormEvent, parentId?: string) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = (parentId ? replyText : commentInput).trim();
    if (!text) return;
    const item: Omit<CommentItem, 'createdAt'> = {
      id: makeId('cmt'),
      authorId: currentUser.uid,
      authorName: currentUser.displayName,
      authorAvatar: currentUser.photoURL || '',
      ...(parentId ? { parentId } : {}),
      text,
      likes: 0,
      pinned: false,
      creatorHeart: false,
    };
    try {
      await addComment(video.id, item);
      setComments((prev) => [{ ...item, createdAt: Date.now() }, ...prev]);
      if (parentId) {
        setReplyText('');
        setReplyTo(null);
      } else {
        setCommentInput('');
      }
    } catch {
      onToast('Failed to post comment.');
    }
  };

  const handlePinOrHeart = async (c: CommentItem, field: 'pinned' | 'creatorHeart') => {
    if (!isCreator) return;
    try {
      await updateComment(video.id, c.id, { [field]: !c[field] });
      setComments((prev) => prev.map((x) => (x.id === c.id ? { ...x, [field]: !x[field] } : x)));
    } catch {
      onToast('Could not update comment.');
    }
  };

  const handleDeleteComment = async (c: CommentItem) => {
    try {
      await deleteComment(video.id, c.id);
      setComments((prev) => prev.filter((x) => x.id !== c.id));
    } catch {
      onToast('Could not delete comment.');
    }
  };

  const handleAddToPlaylist = async (pl: PlaylistItem) => {
    const exists = pl.videoIds?.includes(video.id);
    const nextIds = exists ? pl.videoIds.filter((id) => id !== video.id) : [...(pl.videoIds || []), video.id];
    try {
      await updatePlaylist(pl.id, { videoIds: nextIds });
      onPlaylistsRefresh();
      onToast(exists ? `Removed from ${pl.title}` : `Added to ${pl.title}`);
    } catch {
      onToast('Failed to update playlist.');
    }
  };

  const handleSupportSubmit = async (purpose: 'membership' | 'donation', amount: number, tierName?: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBusySupport(true);
    try {
      const resp = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          currency: 'USD',
          provider: paymentProvider,
          purpose,
          referenceId: video.creatorId,
        }),
      });
      const intent = await resp.json();
      if (!resp.ok) throw new Error(intent.error || 'Payment failed');

      if (purpose === 'membership') {
        await createMembership({
          id: makeId('mem'),
          memberId: currentUser.uid,
          memberName: currentUser.displayName,
          creatorId: video.creatorId,
          creatorName: video.creatorName,
          tierName: tierName || 'Supporter',
          monthlyPrice: amount,
          status: 'active',
        });
      }
      await addEarningsEntry({
        id: makeId('earn'),
        creatorId: video.creatorId,
        source: purpose === 'membership' ? 'membership' : 'donation',
        grossAmount: amount,
        platformSharePct: 15,
        creatorAmount: Number((amount * 0.85).toFixed(2)),
        status: 'pending',
        description: `${purpose === 'membership' ? `${tierName} membership` : 'Direct creator tip'} (${intent.receiptId})`,
      });
      setSupportOpen(false);
      onToast(`Thank you! Receipt ${intent.receiptId} recorded.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Payment could not be completed.');
    } finally {
      setBusySupport(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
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
        targetType: reportType,
        targetId: video.id,
        targetTitle: video.title,
        reason: reportReason,
        details: reportDetails,
        status: 'open',
      });
      setReportOpen(false);
      setReportDetails('');
      onToast(reportType === 'copyright' ? 'Copyright claim filed for review.' : 'Report submitted.');
    } catch {
      onToast('Could not submit report.');
    }
  };

  const handleAdEvent = (campaign: AdCampaign, type: 'impression' | 'click') => {
    if (!currentUser) return;
    if (type === 'impression') {
      void updateAdCampaign(campaign.id, {
        impressions: campaign.impressions + 1,
        spent: Number((campaign.spent + campaign.cpmRate / 1000).toFixed(4)),
      }).catch(() => {});
    } else {
      void updateAdCampaign(campaign.id, {
        clicks: campaign.clicks + 1,
        spent: Number((campaign.spent + campaign.cpcRate).toFixed(2)),
      }).catch(() => {});
      onToast(`Sponsor click recorded for ${campaign.advertiserName}`);
    }
  };

  const topComments = comments.filter((c) => !c.parentId).sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const repliesFor = (id: string) => comments.filter((c) => c.parentId === id);

  return (
    <div className={`max-w-[1480px] mx-auto px-4 lg:px-6 py-5 ${theater ? 'space-y-6' : 'grid grid-cols-1 lg:grid-cols-12 gap-6'}`}>
      <div className={theater ? 'space-y-5' : 'lg:col-span-8 space-y-5 min-w-0'}>
        <VideoPlayer
          video={video}
          resumeSeconds={interaction?.progressSeconds || 0}
          theaterMode={theater}
          onToggleTheater={() => setTheater((t) => !t)}
          onProgress={handleProgress}
          onEnded={() => {
            if (relatedVideos[0]) onSelectVideo(relatedVideos[0]);
          }}
          activeAd={matchingAd}
          onAdEvent={handleAdEvent}
        />

        {/* Video title & actions */}
        <div className="space-y-3">
          <h1 className="text-xl sm:text-2xl font-semibold font-display leading-tight text-[#111318] dark:text-[#F4F5F7]">
            {video.title}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onSelectCreator(video.creatorId)}
                className="w-10 h-10 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0"
              >
                <img src={safeUrl(video.creatorAvatar)} alt={video.creatorName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectCreator(video.creatorId)}
                  className="inline-flex items-center gap-1 font-semibold text-sm hover:text-[#E11D48] transition-colors truncate"
                >
                  {video.creatorName}
                  <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </button>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {video.category} · {video.language || 'English'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubscribe}
                className={`ml-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isSubscribed
                    ? 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    : 'bg-[#111318] dark:bg-white text-white dark:text-[#111318] hover:opacity-90'
                }`}
              >
                {isSubscribed ? 'Subscribed' : 'Subscribe'}
              </button>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium hover:border-[#E11D48] transition-colors whitespace-nowrap shrink-0"
              >
                <Crown className="w-4 h-4 text-amber-500" />
                Join / Support
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleReact('like')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-r border-zinc-200 dark:border-zinc-800 ${
                    interaction?.reaction === 'like' ? 'text-[#E11D48] bg-rose-500/10' : 'hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span className="font-mono tabular-nums text-xs">{formatCount(localLikes)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('dislike')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm ${
                    interaction?.reaction === 'dislike' ? 'text-zinc-900 dark:text-white bg-zinc-200 dark:bg-zinc-800' : 'hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                  aria-label="Dislike"
                >
                  <ThumbsDown className="w-4 h-4" />
                  <span className="sr-only">{localDislikes}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleToggleFlag('watchLater')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm ${
                  interaction?.watchLater ? 'border-[#E11D48] text-[#E11D48]' : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                <Clock className="w-4 h-4" />
                Later
              </button>
              <button
                type="button"
                onClick={() => handleToggleFlag('saved')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm ${
                  interaction?.saved ? 'border-amber-500 text-amber-500' : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                <Bookmark className="w-4 h-4" />
                Save
              </button>
              <button
                type="button"
                onClick={() => setPlaylistOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <ListPlus className="w-4 h-4" />
                Playlist
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.href);
                  onToast('Video link copied');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                aria-label="Report or copyright claim"
              >
                <Flag className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Description & chapters */}
          <div className="bg-zinc-100/80 dark:bg-[#12141A] rounded-xl p-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
              <span>{formatCount(video.views)} views</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(video.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span>{video.category}</span>
              {video.tags?.length ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-500">{video.tags.slice(0, 4).map((t) => `#${t}`).join(' ')}</span>
                </>
              ) : null}
            </div>
            <p className={`text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line ${descExpanded ? '' : 'line-clamp-3'}`}>
              {video.description || 'Published on KinoFlow.'}
            </p>
            {(video.description || '').length > 140 && (
              <button
                type="button"
                onClick={() => setDescExpanded((e) => !e)}
                className="text-xs font-semibold text-zinc-900 dark:text-white hover:underline"
              >
                {descExpanded ? 'Show less' : 'Show more'}
              </button>
            )}

            {video.chapters && video.chapters.length > 0 && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">Chapters</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {video.chapters.map((ch) => (
                    <div key={ch.time} className="flex items-center gap-2 text-xs">
                      <span className="font-mono tabular-nums text-[#E11D48]">{formatDuration(ch.time)}</span>
                      <span className="text-zinc-700 dark:text-zinc-300 truncate">{ch.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Comments section */}
        <section className="space-y-4 pt-2">
          <h2 className="text-lg font-semibold font-display tabular-nums">
            Comments · {comments.length}
          </h2>
          {video.commentsEnabled !== false ? (
            <>
              <form onSubmit={(e) => handleAddComment(e)} className="flex gap-3 items-start">
                <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-xs font-semibold shrink-0">
                  {currentUser?.displayName?.slice(0, 1).toUpperCase() || '?'}
                </div>
                <div className="flex-1 flex gap-2">
                  <input
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={currentUser ? 'Add a public comment...' : 'Sign in to join the conversation...'}
                    className="flex-1 bg-transparent border-b border-zinc-300 dark:border-zinc-700 py-2 text-sm focus:outline-none focus:border-[#E11D48]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C] whitespace-nowrap"
                  >
                    Comment
                  </button>
                </div>
              </form>

              <div className="space-y-5 pt-2">
                {topComments.map((c) => (
                  <div key={c.id} className="space-y-3">
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0">
                        {safeUrl(c.authorAvatar) ? (
                          <img src={safeUrl(c.authorAvatar)} alt={c.authorName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs font-semibold">
                            {c.authorName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-semibold text-[#111318] dark:text-white">{c.authorName}</span>
                          <span>·</span>
                          <span>{formatRelativeTime(c.createdAt)}</span>
                          {c.pinned && (
                            <span className="inline-flex items-center gap-1 text-[#E11D48]">
                              <Pin className="w-3 h-3" /> Pinned
                            </span>
                          )}
                          {c.creatorHeart && (
                            <span className="inline-flex items-center gap-1 text-rose-500">
                              <Heart className="w-3 h-3 fill-rose-500" /> Creator loved
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">{c.text}</p>
                        <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400 pt-0.5">
                          <button type="button" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} className="inline-flex items-center gap-1 hover:text-[#111318] dark:hover:text-white">
                            <Reply className="w-3.5 h-3.5" /> Reply
                          </button>
                          {isCreator && (
                            <>
                              <button type="button" onClick={() => handlePinOrHeart(c, 'pinned')} className="hover:text-[#E11D48]">
                                {c.pinned ? 'Unpin' : 'Pin'}
                              </button>
                              <button type="button" onClick={() => handlePinOrHeart(c, 'creatorHeart')} className="hover:text-[#E11D48]">
                                {c.creatorHeart ? 'Unheart' : 'Heart'}
                              </button>
                            </>
                          )}
                          {(isCreator || currentUser?.uid === c.authorId) && (
                            <button type="button" onClick={() => handleDeleteComment(c)} className="inline-flex items-center gap-1 hover:text-rose-500">
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>

                        {replyTo === c.id && (
                          <form onSubmit={(e) => handleAddComment(e, c.id)} className="flex gap-2 pt-2">
                            <input
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder={`Reply to ${c.authorName}...`}
                              className="flex-1 bg-transparent border-b border-zinc-300 dark:border-zinc-700 py-1.5 text-sm focus:outline-none focus:border-[#E11D48]"
                            />
                            <button type="submit" className="px-3 py-1 rounded bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-medium">
                              Reply
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Nested replies */}
                    {repliesFor(c.id).length > 0 && (
                      <div className="ml-11 pl-4 border-l border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        {repliesFor(c.id).map((r) => (
                          <div key={r.id} className="space-y-0.5">
                            <div className="flex items-center gap-2 text-xs text-zinc-500">
                              <span className="font-semibold text-[#111318] dark:text-white">{r.authorName}</span>
                              <span>·</span>
                              <span>{formatRelativeTime(r.createdAt)}</span>
                            </div>
                            <p className="text-sm text-zinc-700 dark:text-zinc-300">{r.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-500">Comments are turned off for this video.</p>
          )}
        </section>
      </div>

      {/* Related videos rail */}
      <aside className={theater ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5' : 'lg:col-span-4 space-y-4'}>
        {!theater && (
          <h3 className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">Up next</h3>
        )}
        {relatedVideos.map((v) => (
          <VideoCard
            key={v.id}
            video={v}
            compact={!theater}
            onSelect={onSelectVideo}
            onSelectCreator={onSelectCreator}
          />
        ))}
      </aside>

      {/* Playlist Modal */}
      {playlistOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold font-display">Save to playlist</h3>
              <button type="button" onClick={() => setPlaylistOpen(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            {playlists.length === 0 ? (
              <p className="text-sm text-zinc-500">Create a playlist in your Library first.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {playlists.map((pl) => {
                  const has = pl.videoIds?.includes(video.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => handleAddToPlaylist(pl)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-[#E11D48] text-sm"
                    >
                      <span className="truncate">{pl.title}</span>
                      <span className={`text-xs ${has ? 'text-[#E11D48] font-semibold' : 'text-zinc-400'}`}>
                        {has ? 'Added' : 'Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Support & Membership Modal */}
      {supportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold font-display">Support {video.creatorName}</h3>
              <button type="button" onClick={() => setSupportOpen(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-500">Payment gateway (tokenized)</p>
              <div className="grid grid-cols-4 gap-2">
                {(['stripe', 'razorpay', 'paypal', 'upi'] as const).map((gw) => (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => setPaymentProvider(gw)}
                    className={`py-2 rounded-lg border text-xs font-medium capitalize ${
                      paymentProvider === gw ? 'border-[#E11D48] bg-rose-500/10 text-[#E11D48]' : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {gw}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-500">Monthly Channel Membership</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { name: 'Backer', price: 4.99, perk: 'Badge & early cuts' },
                  { name: 'Patron', price: 14.99, perk: 'Member-only videos & Q&A' },
                ].map((tier) => (
                  <button
                    key={tier.name}
                    type="button"
                    disabled={busySupport}
                    onClick={() => handleSupportSubmit('membership', tier.price, tier.name)}
                    className="text-left p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-[#E11D48] space-y-1 transition-colors"
                  >
                    <p className="font-semibold text-sm">{tier.name}</p>
                    <p className="font-mono tabular-nums text-sm text-[#E11D48]">{formatCurrency(tier.price)}/mo</p>
                    <p className="text-xs text-zinc-500">{tier.perk}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <p className="text-xs font-medium text-zinc-500">One-time creator tip</p>
              <div className="flex gap-2">
                {[5, 10, 25, 50].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDonationAmt(amt)}
                    className={`flex-1 py-1.5 rounded-lg border text-xs font-mono tabular-nums ${
                      donationAmt === amt ? 'border-[#E11D48] text-[#E11D48]' : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busySupport}
                onClick={() => handleSupportSubmit('donation', donationAmt)}
                className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C] disabled:opacity-50"
              >
                Send {formatCurrency(donationAmt)} tip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report / Copyright Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleReportSubmit} className="w-full max-w-md bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold font-display">Report or Copyright Claim</h3>
              <button type="button" onClick={() => setReportOpen(false)} aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex gap-2">
              {(['video', 'copyright'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReportType(t)}
                  className={`flex-1 py-2 rounded-lg border text-xs font-medium capitalize ${
                    reportType === t ? 'border-[#E11D48] bg-rose-500/10 text-[#E11D48]' : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {t === 'copyright' ? 'Copyright Takedown' : 'Policy Violation'}
                </button>
              ))}
            </div>
            <input
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason"
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
            />
            <textarea
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              rows={3}
              placeholder="Provide timestamps or evidence..."
              className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
            />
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
