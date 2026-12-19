import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Crown,
  Bell,
  Sun,
  Moon,
  Send,
} from 'lucide-react';
import type {
  CommunityPost,
  LegalTab,
  MembershipItem,
  NotificationItem,
  PlaylistItem,
  UserProfile,
  VideoItem,
} from '../types';
import { VideoCard } from './VideoCard';
import { formatCount, formatCurrency, formatRelativeTime, makeId, safeUrl } from '../lib/format';
import {
  cancelMembership,
  createCommunityPost,
  deletePlaylist,
  fetchMemberships,
  markNotificationRead,
  savePlaylist,
  updateUserProfile,
} from '../lib/dataService';

export const ChannelView: React.FC<{
  creatorId: string;
  videos: VideoItem[];
  posts: CommunityPost[];
  currentUser: UserProfile | null;
  onSelectVideo: (v: VideoItem) => void;
  onPostsRefresh: () => void;
  onToast: (msg: string) => void;
}> = ({ creatorId, videos, posts, currentUser, onSelectVideo, onPostsRefresh, onToast }) => {
  const [tab, setTab] = useState<'videos' | 'shorts' | 'community'>('videos');
  const [postText, setPostText] = useState('');
  const channelVideos = videos.filter((v) => v.creatorId === creatorId && v.kind === 'video');
  const channelShorts = videos.filter((v) => v.creatorId === creatorId && v.kind === 'short');
  const channelPosts = posts.filter((p) => p.creatorId === creatorId);
  const sample = videos.find((v) => v.creatorId === creatorId);
  const displayName = sample?.creatorName || (currentUser?.uid === creatorId ? currentUser.displayName : 'Creator Channel');
  const avatar = sample?.creatorAvatar || (currentUser?.uid === creatorId ? currentUser.photoURL : '');
  const totalViews = videos.filter((v) => v.creatorId === creatorId).reduce((s, v) => s + v.views, 0);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !postText.trim()) return;
    try {
      await createCommunityPost({
        id: makeId('post'),
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        creatorAvatar: currentUser.photoURL || '',
        kind: 'text',
        text: postText.trim(),
        likes: 0,
      });
      setPostText('');
      onPostsRefresh();
      onToast('Community update published.');
    } catch {
      onToast('Could not publish post.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center gap-5 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div className="w-20 h-20 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0">
          {safeUrl(avatar) && <img src={safeUrl(avatar)} alt={displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />}
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold font-display inline-flex items-center gap-2">
            {displayName}
            <CheckCircle2 className="w-5 h-5 text-zinc-400" />
          </h1>
          <p className="text-xs text-zinc-500 tabular-nums">
            {formatCount(totalViews)} total views · {channelVideos.length + channelShorts.length} uploads
          </p>
        </div>
      </div>

      <div className="flex gap-2 border-b border-zinc-200 dark:border-zinc-800">
        {(['videos', 'shorts', 'community'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 ${tab === t ? 'border-[#E11D48] text-[#111318] dark:text-white' : 'border-transparent text-zinc-500'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'videos' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {channelVideos.map((v) => <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />)}
          {channelVideos.length === 0 && <p className="text-sm text-zinc-500">No long-form videos yet.</p>}
        </div>
      )}

      {tab === 'shorts' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {channelShorts.map((s) => (
            <button key={s.id} type="button" onClick={() => onSelectVideo(s)} className="text-left space-y-2 group">
              <div className="aspect-[9/16] rounded-xl overflow-hidden bg-zinc-900">
                <img src={safeUrl(s.thumbnailUrl)} alt={s.title} referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
              </div>
              <p className="text-xs font-medium line-clamp-2">{s.title}</p>
            </button>
          ))}
        </div>
      )}

      {tab === 'community' && (
        <div className="max-w-2xl space-y-4">
          {currentUser?.uid === creatorId && (
            <form onSubmit={handleCreatePost} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 space-y-3">
              <textarea value={postText} onChange={(e) => setPostText(e.target.value)} rows={2} placeholder="Share a community update..." className="w-full bg-transparent text-sm focus:outline-none" />
              <div className="flex justify-end">
                <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#E11D48] text-white text-xs font-medium">
                  <Send className="w-3.5 h-3.5" /> Post update
                </button>
              </div>
            </form>
          )}
          {channelPosts.map((p) => (
            <div key={p.id} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 space-y-2">
              <div className="text-xs text-zinc-500">{p.creatorName} · {formatRelativeTime(p.createdAt)}</div>
              <p className="text-sm">{p.text}</p>
              {p.pollOptions && p.pollOptions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {p.pollOptions.map((opt) => (
                    <div key={opt.label} className="flex justify-between text-xs px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900">
                      <span>{opt.label}</span>
                      <span className="font-mono tabular-nums text-zinc-500">{opt.votes} votes</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const PlaylistsView: React.FC<{
  playlists: PlaylistItem[];
  videos: VideoItem[];
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onSelectVideo: (v: VideoItem) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}> = ({ playlists, videos, currentUser, onRequireAuth, onSelectVideo, onRefresh, onToast }) => {
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-3">
        <h1 className="text-xl font-semibold font-display">Playlists</h1>
        <p className="text-sm text-zinc-500">Sign in to organize videos into public or private playlists.</p>
        <button type="button" onClick={onRequireAuth} className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm">Sign in</button>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await savePlaylist({
        id: makeId('pl'),
        ownerId: currentUser.uid,
        title: title.trim(),
        visibility,
        videoIds: [],
      });
      setTitle('');
      onRefresh();
      onToast('Playlist created.');
    } catch {
      onToast('Could not create playlist.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold font-display">Your Playlists</h1>
        <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New playlist title" className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')} className="px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
          <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium">
            <Plus className="w-4 h-4" /> Create
          </button>
        </form>
      </div>

      {playlists.length === 0 ? (
        <p className="text-sm text-zinc-500 py-10">No playlists yet. Create one above.</p>
      ) : (
        <div className="space-y-6">
          {playlists.map((pl) => {
            const plVideos = videos.filter((v) => pl.videoIds?.includes(v.id));
            return (
              <div key={pl.id} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">{pl.title}</h2>
                    <p className="text-xs text-zinc-500 capitalize">{pl.visibility} · {plVideos.length} videos</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => { await deletePlaylist(pl.id); onRefresh(); onToast('Playlist deleted'); }}
                    className="p-2 text-zinc-400 hover:text-rose-500"
                    aria-label="Delete playlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {plVideos.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {plVideos.map((v) => <VideoCard key={v.id} video={v} onSelect={onSelectVideo} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const MembershipsView: React.FC<{
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}> = ({ currentUser, onRequireAuth, onToast }) => {
  const [list, setList] = useState<MembershipItem[]>([]);

  useEffect(() => {
    if (!currentUser) return;
    void fetchMemberships(currentUser.uid).then(setList).catch(() => setList([]));
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-3">
        <Crown className="w-9 h-9 mx-auto text-amber-500" />
        <h1 className="text-xl font-semibold font-display">Memberships</h1>
        <p className="text-sm text-zinc-500">Sign in to manage active channel memberships and receipts.</p>
        <button type="button" onClick={onRequireAuth} className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm">Sign in</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 lg:px-6 py-6 space-y-5">
      <h1 className="text-2xl font-semibold font-display">Channel Memberships</h1>
      {list.length === 0 ? (
        <p className="text-sm text-zinc-500 py-8">You have no active memberships yet. Support any creator from the Watch page.</p>
      ) : (
        <div className="space-y-3">
          {list.map((m) => (
            <div key={m.id} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-sm">{m.creatorName} — {m.tierName}</p>
                <p className="text-xs text-zinc-500 font-mono tabular-nums">{formatCurrency(m.monthlyPrice)}/mo · <span className="capitalize font-sans">{m.status}</span></p>
              </div>
              {m.status === 'active' && (
                <button
                  type="button"
                  onClick={async () => {
                    await cancelMembership(m.id);
                    setList((prev) => prev.map((x) => (x.id === m.id ? { ...x, status: 'cancelled' } : x)));
                    onToast('Membership cancelled.');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs hover:text-rose-500"
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const NotificationsView: React.FC<{
  notifications: NotificationItem[];
  onRefresh: () => void;
}> = ({ notifications, onRefresh }) => (
  <div className="max-w-3xl mx-auto px-4 lg:px-6 py-6 space-y-5">
    <h1 className="text-2xl font-semibold font-display">Notifications</h1>
    {notifications.length === 0 ? (
      <div className="py-12 text-center text-zinc-500 space-y-2">
        <Bell className="w-8 h-8 mx-auto opacity-50" />
        <p className="text-sm">You&apos;re all caught up.</p>
      </div>
    ) : (
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-hidden">
        {notifications.map((n) => (
          <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-65' : ''}`}>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">{n.title}</p>
              <p className="text-xs text-zinc-500">{n.body} · {formatRelativeTime(n.createdAt)}</p>
            </div>
            {!n.read && (
              <button
                type="button"
                onClick={async () => { await markNotificationRead(n.id); onRefresh(); }}
                className="text-xs text-[#E11D48] font-medium whitespace-nowrap"
              >
                Mark read
              </button>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
);

export const SettingsView: React.FC<{
  currentUser: UserProfile | null;
  dark: boolean;
  onToggleTheme: () => void;
  onProfileUpdated: (p: UserProfile) => void;
  onToast: (msg: string) => void;
}> = ({ currentUser, dark, onToggleTheme, onProfileUpdated, onToast }) => {
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [handle, setHandle] = useState(currentUser?.handle || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [privacy, setPrivacy] = useState<'public' | 'private'>(currentUser?.accountPrivacy || 'public');

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.displayName);
    setHandle(currentUser.handle);
    setBio(currentUser.bio || '');
    setPrivacy(currentUser.accountPrivacy);
  }, [currentUser]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await updateUserProfile(currentUser.uid, { displayName, handle, bio, accountPrivacy: privacy });
      onProfileUpdated({ ...currentUser, displayName, handle, bio, accountPrivacy: privacy });
      onToast('Profile settings saved.');
    } catch {
      onToast('Could not save settings.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <h1 className="text-2xl font-semibold font-display">Settings</h1>

      <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Appearance</p>
          <p className="text-xs text-zinc-500">Switch between light and obsidian dark mode.</p>
        </div>
        <button type="button" onClick={onToggleTheme} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium">
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {dark ? 'Light mode' : 'Dark mode'}
        </button>
      </div>

      {currentUser && (
        <form onSubmit={handleSave} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold">Channel profile & privacy</h2>
          <div>
            <label className="text-xs text-zinc-500">Display Name</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-500">Channel Handle</label>
            <input value={handle} onChange={(e) => setHandle(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-500">Bio</label>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="text-xs text-zinc-500">Account privacy</label>
            <select value={privacy} onChange={(e) => setPrivacy(e.target.value as 'public' | 'private')} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
              <option value="public">Public channel</option>
              <option value="private">Private profile</option>
            </select>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]">
            Save profile
          </button>
        </form>
      )}
    </div>
  );
};

export const LegalView: React.FC<{ tab: LegalTab; platformName: string; onTab: (t: LegalTab) => void }> = ({
  tab,
  platformName,
  onTab,
}) => (
  <div className="max-w-3xl mx-auto px-4 lg:px-6 py-8 space-y-6">
    <div className="flex gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-3 text-sm font-medium">
      {([
        { id: 'privacy', label: 'Privacy Policy' },
        { id: 'terms', label: 'Terms of Service' },
        { id: 'guidelines', label: 'Community Guidelines' },
      ] as const).map((t) => (
        <button key={t.id} type="button" onClick={() => onTab(t.id)} className={tab === t.id ? 'text-[#E11D48]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'}>
          {t.label}
        </button>
      ))}
    </div>
    <div className="space-y-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
      <h1 className="text-2xl font-semibold font-display text-[#111318] dark:text-white">
        {tab === 'privacy' ? 'Privacy Policy' : tab === 'terms' ? 'Terms of Service' : 'Community Guidelines'}
      </h1>
      <p>
        {platformName} isolates personal account details from public channel profiles. Payment transactions are handled through tokenized gateway intents without storing raw card numbers on platform servers.
      </p>
      <p>
        Creators retain ownership of uploaded works and grant {platformName} a non-exclusive license to transcode, distribute, and monetize public content according to the active Partner Program revenue-share policy.
      </p>
      <p>
        Harassment, spam, deceptive metadata, and unauthorized copyrighted re-uploads are subject to review and takedown through the platform moderation queue.
      </p>
    </div>
  </div>
);
