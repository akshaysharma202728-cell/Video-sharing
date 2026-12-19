import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Home,
  Compass,
  Flame,
  Clapperboard,
  Radio,
  Search,
  Upload,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  History,
  ThumbsUp,
  ListVideo,
  Crown,
  LayoutDashboard,
  BarChart3,
  DollarSign,
  Wallet,
  Megaphone,
  ShieldCheck,
  Settings,
  LogOut,
  Play,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase';
import {
  DEFAULT_SETTINGS,
  ensureUserProfile,
  fetchAdCampaigns,
  fetchCommunityPosts,
  fetchLiveStreams,
  fetchNotifications,
  fetchPlatformSettings,
  fetchPlaylists,
  fetchPublicVideos,
  fetchSearchHistory,
  fetchSubscriptions,
  fetchUserInteractions,
  saveSearchQuery,
  seedEditorialCatalog,
} from './lib/dataService';
import {
  CATEGORIES,
  GENERATED_MEDIA,
  type AdCampaign,
  type CommunityPost,
  type LegalTab,
  type LiveStreamItem,
  type NotificationItem,
  type PageRoute,
  type PlatformSettings,
  type PlaylistItem,
  type SearchHistoryItem,
  type SubscriptionItem,
  type UserProfile,
  type VideoInteraction,
  type VideoItem,
} from './types';
import { formatCount, formatDuration, safeUrl } from './lib/format';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VideoCard } from './components/VideoCard';
import { WatchView } from './components/WatchView';
import { ShortsFeed } from './components/ShortsFeed';
import { UploadStudio } from './components/UploadStudio';
import { CreatorStudio } from './components/CreatorStudio';
import { LiveStreamHub } from './components/LiveStreamHub';
import { AdminDashboard, AdvertiserDashboard } from './components/AdsAndAdmin';
import {
  ChannelView,
  LegalView,
  MembershipsView,
  NotificationsView,
  PlaylistsView,
  SettingsView,
} from './components/LibraryViews';

const TRENDING_SEARCHES = ['alpine cinema', 'modular studio', 'analog synth', 'ramen craft', 'osaka skate'];

function KinoFlowLogo({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="6" fill="#E11D48" />
        <path d="M9.5 7.75L16.5 12L9.5 16.25V7.75Z" fill="#FFFFFF" />
      </svg>
      <span className="font-display font-bold text-lg tracking-tight text-[#111318] dark:text-white">
        {name}
      </span>
    </span>
  );
}

function AppShell() {
  const [dark, setDark] = useState(true);
  const [route, setRoute] = useState<PageRoute>('home');
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [activeAds, setActiveAds] = useState<AdCampaign[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [interactions, setInteractions] = useState<VideoInteraction[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>([]);

  const [category, setCategory] = useState<string>('All');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);

  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [uploadKind, setUploadKind] = useState<'video' | 'short'>('video');
  const [uploadSound, setUploadSound] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  // Sync Tailwind dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const profile = await ensureUserProfile(fbUser);
          setCurrentUser(profile);
        } catch {
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshPublic = async () => {
    setLoadingVideos(true);
    try {
      const [v, s, p, a, cfg] = await Promise.all([
        fetchPublicVideos(40),
        fetchLiveStreams().catch(() => []),
        fetchCommunityPosts().catch(() => []),
        fetchAdCampaigns(undefined, true).catch(() => []),
        fetchPlatformSettings(),
      ]);
      setVideos(v);
      setLiveStreams(s);
      setCommunityPosts(p);
      setActiveAds(a);
      setSettings(cfg);
    } catch {
      setVideos([]);
    } finally {
      setLoadingVideos(false);
    }
  };

  const refreshUserData = async (uid: string) => {
    const [pl, subs, ints, ntfs, hist] = await Promise.all([
      fetchPlaylists(uid).catch(() => []),
      fetchSubscriptions(uid).catch(() => []),
      fetchUserInteractions(uid).catch(() => []),
      fetchNotifications(uid).catch(() => []),
      fetchSearchHistory(uid).catch(() => []),
    ]);
    setPlaylists(pl);
    setSubscriptions(subs);
    setInteractions(ints);
    setNotifications(ntfs);
    setSearchHistory(hist);
  };

  useEffect(() => {
    void refreshPublic();
  }, []);

  useEffect(() => {
    if (authReady && currentUser) {
      void refreshUserData(currentUser.uid);
    } else if (authReady && !currentUser) {
      setPlaylists([]);
      setSubscriptions([]);
      setInteractions([]);
      setNotifications([]);
      setSearchHistory([]);
    }
  }, [authReady, currentUser?.uid]);

  const handleAuth = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setCurrentUser(null);
    setRoute('home');
    showToast('Signed out.');
  };

  const handleSeed = async () => {
    if (!currentUser) {
      await handleAuth();
      return;
    }
    setSeeding(true);
    try {
      await seedEditorialCatalog(currentUser);
      await refreshPublic();
      showToast('Sample catalog loaded.');
    } catch {
      showToast('Could not load sample catalog. Ensure your account email is verified.');
    } finally {
      setSeeding(false);
    }
  };

  const openVideo = (v: VideoItem) => {
    if (v.kind === 'short') {
      setRoute('shorts');
      return;
    }
    setSelectedVideo(v);
    setRoute('watch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openChannel = (creatorId: string) => {
    setSelectedChannelId(creatorId);
    setRoute('channel');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (target: PageRoute) => {
    setRoute(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitSearch = (qText?: string) => {
    const q = (qText ?? searchInput).trim();
    setSearchInput(q);
    setSearchQuery(q);
    setSearchFocus(false);
    if (q) {
      setRoute('search');
      if (currentUser) void saveSearchQuery(currentUser.uid, q);
    }
  };

  const longVideos = useMemo(() => videos.filter((v) => v.kind === 'video'), [videos]);
  const shorts = useMemo(() => videos.filter((v) => v.kind === 'short'), [videos]);
  const filteredVideos = useMemo(
    () => (category === 'All' ? longVideos : longVideos.filter((v) => v.category === category)),
    [longVideos, category],
  );
  const trendingVideos = useMemo(
    () => videos.slice().sort((a, b) => (b.views || 0) - (a.views || 0)),
    [videos],
  );
  const searchResults = useMemo(() => {
    const q = searchQuery.toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q),
    );
  }, [videos, searchQuery]);

  const autocomplete = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return [];
    return videos.filter((v) => v.title.toLowerCase().includes(q)).slice(0, 5).map((v) => v.title);
  }, [videos, searchInput]);

  const subscribedIds = useMemo(() => new Set(subscriptions.map((s) => s.creatorId)), [subscriptions]);
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const heroVideo = filteredVideos[0] || longVideos[0] || null;
  const inFeedAd = activeAds.find((a) => a.status === 'active' && (a.format === 'display' || a.format === 'banner' || a.format === 'in_feed')) || null;

  const progressMap = useMemo(() => {
    const m: Record<string, number> = {};
    interactions.forEach((i) => {
      m[i.videoId] = i.progressSeconds || 0;
    });
    return m;
  }, [interactions]);

  const historyVideos = useMemo(() => {
    const ids = new Set(interactions.filter((i) => i.progressSeconds > 0).map((i) => i.videoId));
    return videos.filter((v) => ids.has(v.id));
  }, [videos, interactions]);

  const likedVideos = useMemo(() => {
    const ids = new Set(interactions.filter((i) => i.reaction === 'like').map((i) => i.videoId));
    return videos.filter((v) => ids.has(v.id));
  }, [videos, interactions]);

  const navSections = [
    {
      label: '',
      items: [
        { id: 'home' as PageRoute, label: 'Home', icon: Home },
        { id: 'explore' as PageRoute, label: 'Explore', icon: Compass },
        { id: 'trending' as PageRoute, label: 'Trending', icon: Flame },
        { id: 'shorts' as PageRoute, label: 'Shorts', icon: Clapperboard },
        { id: 'live' as PageRoute, label: 'Live', icon: Radio },
      ],
    },
    {
      label: 'Library',
      items: [
        { id: 'history' as PageRoute, label: 'History', icon: History },
        { id: 'liked' as PageRoute, label: 'Liked Videos', icon: ThumbsUp },
        { id: 'playlists' as PageRoute, label: 'Playlists', icon: ListVideo },
        { id: 'memberships' as PageRoute, label: 'Memberships', icon: Crown },
      ],
    },
    {
      label: 'Creator',
      items: [
        { id: 'studio' as PageRoute, label: 'Creator Studio', icon: LayoutDashboard },
        { id: 'upload' as PageRoute, label: 'Upload', icon: Upload },
        { id: 'analytics' as PageRoute, label: 'Analytics', icon: BarChart3 },
        { id: 'monetization' as PageRoute, label: 'Monetization', icon: DollarSign },
        { id: 'earnings' as PageRoute, label: 'Earnings', icon: Wallet },
      ],
    },
    {
      label: 'Platform',
      items: [
        { id: 'advertiser' as PageRoute, label: 'Advertisers', icon: Megaphone },
        ...(currentUser?.role === 'admin'
          ? [{ id: 'admin' as PageRoute, label: 'Admin Panel', icon: ShieldCheck }]
          : []),
        { id: 'settings' as PageRoute, label: 'Settings', icon: Settings },
      ],
    },
  ];

  const myVideos = useMemo(
    () => (currentUser ? videos.filter((v) => v.creatorId === currentUser.uid) : []),
    [videos, currentUser],
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] dark:bg-[#0A0B0E] text-[#111318] dark:text-[#F4F5F7]">
      {/* Sticky Single-Row Header */}
      <header className="sticky top-0 z-40 h-14 px-3 sm:px-5 flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/90 bg-white/95 dark:bg-[#0A0B0E]/95 backdrop-blur">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) setMobileMenuOpen((o) => !o);
              else setSidebarOpen((o) => !o);
            }}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Toggle navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button type="button" onClick={() => navigate('home')} aria-label="Home">
            <KinoFlowLogo name={settings.platformName} />
          </button>
        </div>

        {/* Search with autocomplete */}
        <div className="relative flex-1 max-w-xl hidden sm:block">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch();
            }}
            className="flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#12141A] focus-within:border-[#E11D48] overflow-hidden"
          >
            <input
              value={searchInput}
              onFocus={() => setSearchFocus(true)}
              onBlur={() => window.setTimeout(() => setSearchFocus(false), 180)}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos, shorts, creators..."
              className="flex-1 bg-transparent px-3.5 py-1.5 text-sm focus:outline-none"
            />
            <button type="submit" className="px-3 py-1.5 text-zinc-500 hover:text-[#E11D48]" aria-label="Search">
              <Search className="w-4 h-4" />
            </button>
          </form>

          {searchFocus && (
            <div className="absolute left-0 right-0 top-11 bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-2 space-y-1 z-50">
              {autocomplete.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] text-zinc-400">Suggestions</p>
                  {autocomplete.map((title) => (
                    <button key={title} type="button" onMouseDown={() => submitSearch(title)} className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 truncate">
                      {title}
                    </button>
                  ))}
                </div>
              )}
              {searchHistory.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] text-zinc-400">Recent searches</p>
                  {searchHistory.slice(0, 4).map((h) => (
                    <button key={h.id} type="button" onMouseDown={() => submitSearch(h.query)} className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center gap-2">
                      <History className="w-3 h-3 text-zinc-400" /> {h.query}
                    </button>
                  ))}
                </div>
              )}
              <div>
                <p className="px-2.5 py-1 text-[11px] text-zinc-400">Trending searches</p>
                {TRENDING_SEARCHES.map((t) => (
                  <button key={t} type="button" onMouseDown={() => submitSearch(t)} className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-zinc-100 dark:hover:bg-zinc-900">
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setUploadKind('video');
              setUploadSound('');
              navigate('upload');
            }}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E11D48] text-white text-xs font-medium hover:bg-[#BE123C] whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Create
          </button>
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Toggle theme"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => navigate('notifications')}
            className="relative p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E11D48]" />
            )}
          </button>

          {currentUser ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openChannel(currentUser.uid)}
                className="w-8 h-8 rounded-full overflow-hidden border border-zinc-300 dark:border-zinc-700"
                aria-label="Open my channel"
              >
                <img src={safeUrl(currentUser.photoURL) || GENERATED_MEDIA.avatarMain} alt={currentUser.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </button>
              <button type="button" onClick={handleSignOut} className="hidden sm:inline-flex p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-500" aria-label="Sign out">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAuth}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-[#E11D48] whitespace-nowrap"
            >
              <UserIcon className="w-3.5 h-3.5" />
              Sign in
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        {sidebarOpen && (
          <aside className="hidden lg:flex flex-col w-56 shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0A0B0E] px-2.5 py-4 space-y-5 overflow-y-auto h-[calc(100vh-56px)] sticky top-14">
            {navSections.map((sec, idx) => (
              <div key={idx} className="space-y-0.5">
                {sec.label && (
                  <p className="px-3 pb-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                    {sec.label}
                  </p>
                )}
                {sec.items.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-zinc-100 dark:bg-[#161922] text-[#E11D48]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-[#111318] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="mt-auto pt-4 border-t border-zinc-200 dark:border-zinc-800 px-3 space-y-1 text-[11px] text-zinc-500">
              <div className="flex flex-wrap gap-x-2 gap-y-1">
                <button type="button" onClick={() => { setLegalTab('privacy'); navigate('legal'); }} className="hover:underline">Privacy</button>
                <button type="button" onClick={() => { setLegalTab('terms'); navigate('legal'); }} className="hover:underline">Terms</button>
                <button type="button" onClick={() => { setLegalTab('guidelines'); navigate('legal'); }} className="hover:underline">Guidelines</button>
              </div>
              <p>© {new Date().getFullYear()} {settings.platformName}</p>
            </div>
          </aside>
        )}

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-[#0A0B0E] h-full p-4 overflow-y-auto space-y-5 z-10 border-r border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <KinoFlowLogo name={settings.platformName} />
                <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu"><X className="w-5 h-5" /></button>
              </div>
              {navSections.map((sec, idx) => (
                <div key={idx} className="space-y-0.5">
                  {sec.label && <p className="px-3 pb-1 text-[11px] text-zinc-400">{sec.label}</p>}
                  {sec.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${route === item.id ? 'bg-zinc-100 dark:bg-zinc-900 text-[#E11D48] font-medium' : 'text-zinc-600 dark:text-zinc-400'}`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </aside>
          </div>
        )}

        {/* Main View Area */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-8">
          {(route === 'home' || route === 'explore') && (
            <div className="max-w-[1480px] mx-auto px-4 lg:px-6 py-5 space-y-8">
              {/* Interactive category filter strip */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      category === c
                        ? 'bg-[#111318] dark:bg-white text-white dark:text-[#111318]'
                        : 'bg-zinc-100 dark:bg-[#14171F] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {loadingVideos ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="space-y-2 animate-pulse">
                      <div className="aspect-video rounded-xl bg-zinc-200 dark:bg-zinc-800/70" />
                      <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800/70" />
                      <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800/70" />
                    </div>
                  ))}
                </div>
              ) : videos.length === 0 ? (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden bg-white dark:bg-[#12141A]">
                  <div className="lg:col-span-6 p-8 lg:p-12 flex flex-col justify-center space-y-5">
                    <h1 className="text-3xl sm:text-4xl font-bold font-display leading-tight text-balance">
                      Cinema-grade streaming for independent creators.
                    </h1>
                    <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-lg leading-relaxed">
                      Watch long-form films, vertical Shorts, and live broadcasts. Upload with adaptive encoding, run ad campaigns, and manage creator monetization with an auditable earnings ledger.
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeed}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C] disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4" />
                        {seeding ? 'Loading catalog...' : currentUser ? 'Load sample catalog' : 'Sign in & load catalog'}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('upload')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium hover:border-[#E11D48]"
                      >
                        <Upload className="w-4 h-4" />
                        Upload video
                      </button>
                    </div>
                  </div>
                  <div className="lg:col-span-6 relative min-h-[280px]">
                    <img
                      src={GENERATED_MEDIA.heroMountain}
                      alt="Featured alpine cinematography"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </section>
              ) : (
                <>
                  {/* Hero spotlight video */}
                  {heroVideo && route === 'home' && category === 'All' && (
                    <section
                      onClick={() => openVideo(heroVideo)}
                      className="relative grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white dark:bg-[#12141A] border border-zinc-200 dark:border-zinc-800 cursor-pointer group"
                    >
                      <div className="lg:col-span-7 relative aspect-video lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-zinc-900">
                        <img
                          src={safeUrl(heroVideo.thumbnailUrl)}
                          alt={heroVideo.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono tabular-nums">
                          {formatDuration(heroVideo.duration)}
                        </span>
                      </div>
                      <div className="lg:col-span-5 p-6 lg:p-8 flex flex-col justify-center space-y-4">
                        <p className="text-xs font-medium text-[#E11D48]">Featured release · {heroVideo.category}</p>
                        <h1 className="text-2xl sm:text-3xl font-bold font-display leading-tight text-balance group-hover:text-[#E11D48] transition-colors">
                          {heroVideo.title}
                        </h1>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 line-clamp-3">
                          {heroVideo.description}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                          <span>{heroVideo.creatorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatCount(heroVideo.views)} views</span>
                        </div>
                        <div className="pt-1">
                          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium">
                            <Play className="w-4 h-4 fill-white" /> Watch now
                          </span>
                        </div>
                      </div>
                    </section>
                  )}

                  {/* Videos grid */}
                  <section className="space-y-4">
                    <h2 className="text-lg font-semibold font-display">
                      {category === 'All' ? 'Recommended videos' : category}
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-7">
                      {filteredVideos.map((v) => (
                        <VideoCard
                          key={v.id}
                          video={v}
                          onSelect={openVideo}
                          onSelectCreator={openChannel}
                          progressSeconds={progressMap[v.id] || 0}
                        />
                      ))}
                    </div>
                  </section>

                  {/* Sponsored banner ad slot when active */}
                  {inFeedAd && (
                    <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        {safeUrl(inFeedAd.creativeUrl) && (
                          <img src={safeUrl(inFeedAd.creativeUrl)} alt={inFeedAd.title} referrerPolicy="no-referrer" className="w-24 aspect-video rounded-lg object-cover shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500">Sponsored · {inFeedAd.advertiserName}</p>
                          <p className="font-semibold text-sm truncate">{inFeedAd.title}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('advertiser')}
                        className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-[#E11D48] whitespace-nowrap"
                      >
                        Learn more
                      </button>
                    </section>
                  )}

                  {/* Shorts horizontal shelf */}
                  {shorts.length > 0 && (
                    <section className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold font-display inline-flex items-center gap-2">
                          <Clapperboard className="w-5 h-5 text-[#E11D48]" /> Shorts
                        </h2>
                        <button type="button" onClick={() => navigate('shorts')} className="text-xs font-medium text-[#E11D48] hover:underline">
                          Open Shorts feed
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {shorts.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => navigate('shorts')}
                            className="text-left group space-y-2"
                          >
                            <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-zinc-900">
                              <img src={safeUrl(s.thumbnailUrl)} alt={s.title} referrerPolicy="no-referrer" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                              <span className="absolute bottom-2 left-2 right-2 text-white text-xs font-medium line-clamp-2">{s.title}</span>
                            </div>
                            <p className="text-[11px] text-zinc-500 tabular-nums">{formatCount(s.views)} views</p>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {route === 'trending' && (
            <div className="max-w-[1480px] mx-auto px-4 lg:px-6 py-6 space-y-5">
              <h1 className="text-2xl font-semibold font-display inline-flex items-center gap-2">
                <Flame className="w-6 h-6 text-[#E11D48]" /> Trending Now
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {trendingVideos.map((v) => (
                  <VideoCard key={v.id} video={v} onSelect={openVideo} onSelectCreator={openChannel} />
                ))}
              </div>
            </div>
          )}

          {route === 'search' && (
            <div className="max-w-[1480px] mx-auto px-4 lg:px-6 py-6 space-y-5">
              <h1 className="text-xl font-semibold font-display">
                Results for &ldquo;{searchQuery}&rdquo; · {searchResults.length}
              </h1>
              {searchResults.length === 0 ? (
                <p className="text-sm text-zinc-500">No videos matched your search.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {searchResults.map((v) => (
                    <VideoCard key={v.id} video={v} onSelect={openVideo} onSelectCreator={openChannel} />
                  ))}
                </div>
              )}
            </div>
          )}

          {route === 'shorts' && (
            <ShortsFeed
              shorts={shorts}
              currentUser={currentUser}
              subscribedIds={subscribedIds}
              onRequireAuth={handleAuth}
              onSubscriptionChange={(creatorId, sub) => {
                setSubscriptions((prev) =>
                  sub
                    ? [...prev, { subscriberId: currentUser?.uid || '', creatorId, creatorName: '', notify: true }]
                    : prev.filter((s) => s.creatorId !== creatorId),
                );
              }}
              onOpenRemix={(sound) => {
                setUploadKind('short');
                setUploadSound(sound);
                navigate('upload');
              }}
              onToast={showToast}
              onVideoUpdated={(videoId, patch) => {
                setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, ...patch } : v)));
              }}
            />
          )}

          {route === 'watch' && selectedVideo && (
            <WatchView
              video={selectedVideo}
              relatedVideos={longVideos.filter((v) => v.id !== selectedVideo.id).slice(0, 8)}
              currentUser={currentUser}
              playlists={playlists}
              subscribedIds={subscribedIds}
              activeAds={activeAds}
              onSelectVideo={openVideo}
              onSelectCreator={openChannel}
              onRequireAuth={handleAuth}
              onSubscriptionChange={(creatorId, sub) => {
                setSubscriptions((prev) =>
                  sub
                    ? [...prev, { subscriberId: currentUser?.uid || '', creatorId, creatorName: selectedVideo.creatorName, notify: true }]
                    : prev.filter((s) => s.creatorId !== creatorId),
                );
              }}
              onPlaylistsRefresh={() => currentUser && void refreshUserData(currentUser.uid)}
              onToast={showToast}
            />
          )}

          {route === 'upload' && (
            <UploadStudio
              currentUser={currentUser}
              initialKind={uploadKind}
              initialSound={uploadSound}
              maxShortDuration={settings.maxShortDurationSec}
              onRequireAuth={handleAuth}
              onPublished={(v) => {
                setVideos((prev) => [v, ...prev]);
                if (v.kind === 'short') navigate('shorts');
                else {
                  setSelectedVideo(v);
                  navigate('watch');
                }
              }}
              onToast={showToast}
            />
          )}

          {(route === 'studio' || route === 'analytics' || route === 'monetization' || route === 'earnings') && (
            <CreatorStudio
              currentUser={currentUser}
              myVideos={myVideos}
              settings={settings}
              initialTab={
                route === 'analytics'
                  ? 'analytics'
                  : route === 'monetization'
                    ? 'monetization'
                    : route === 'earnings'
                      ? 'earnings'
                      : 'overview'
              }
              onRequireAuth={handleAuth}
              onRefreshVideos={() => void refreshPublic()}
              onOpenUpload={() => {
                setUploadKind('video');
                navigate('upload');
              }}
              onToast={showToast}
            />
          )}

          {route === 'live' && (
            <LiveStreamHub
              streams={liveStreams}
              currentUser={currentUser}
              onRequireAuth={handleAuth}
              onRefresh={() => void refreshPublic()}
              onToast={showToast}
            />
          )}

          {route === 'advertiser' && (
            <AdvertiserDashboard currentUser={currentUser} onRequireAuth={handleAuth} onToast={showToast} />
          )}

          {route === 'admin' && (
            <AdminDashboard
              currentUser={currentUser}
              settings={settings}
              onSettingsUpdated={setSettings}
              onSeedCatalog={handleSeed}
              onToast={showToast}
            />
          )}

          {route === 'channel' && (
            <ChannelView
              creatorId={selectedChannelId || currentUser?.uid || ''}
              videos={videos}
              posts={communityPosts}
              currentUser={currentUser}
              onSelectVideo={openVideo}
              onPostsRefresh={() => void refreshPublic()}
              onToast={showToast}
            />
          )}

          {route === 'playlists' && (
            <PlaylistsView
              playlists={playlists}
              videos={videos}
              currentUser={currentUser}
              onRequireAuth={handleAuth}
              onSelectVideo={openVideo}
              onRefresh={() => currentUser && void refreshUserData(currentUser.uid)}
              onToast={showToast}
            />
          )}

          {route === 'history' && (
            <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-5">
              <h1 className="text-2xl font-semibold font-display">Watch History & Continue Watching</h1>
              {historyVideos.length === 0 ? (
                <p className="text-sm text-zinc-500">Videos you watch while signed in will appear here with resume positions.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {historyVideos.map((v) => (
                    <VideoCard key={v.id} video={v} onSelect={openVideo} progressSeconds={progressMap[v.id] || 0} />
                  ))}
                </div>
              )}
            </div>
          )}

          {route === 'liked' && (
            <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-5">
              <h1 className="text-2xl font-semibold font-display">Liked Videos</h1>
              {likedVideos.length === 0 ? (
                <p className="text-sm text-zinc-500">Like any video or Short to keep it in your library.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {likedVideos.map((v) => <VideoCard key={v.id} video={v} onSelect={openVideo} />)}
                </div>
              )}
            </div>
          )}

          {route === 'memberships' && (
            <MembershipsView currentUser={currentUser} onRequireAuth={handleAuth} onToast={showToast} />
          )}

          {route === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onRefresh={() => currentUser && void refreshUserData(currentUser.uid)}
            />
          )}

          {route === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              dark={dark}
              onToggleTheme={() => setDark((d) => !d)}
              onProfileUpdated={setCurrentUser}
              onToast={showToast}
            />
          )}

          {route === 'legal' && (
            <LegalView tab={legalTab} platformName={settings.platformName} onTab={setLegalTab} />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 dark:bg-[#0A0B0E]/95 backdrop-blur border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-around px-1">
        {([
          { id: 'home' as PageRoute, label: 'Home', icon: Home },
          { id: 'shorts' as PageRoute, label: 'Shorts', icon: Clapperboard },
          { id: 'upload' as PageRoute, label: 'Upload', icon: Upload },
          { id: 'live' as PageRoute, label: 'Live', icon: Radio },
          { id: 'studio' as PageRoute, label: 'Studio', icon: LayoutDashboard },
        ]).map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[10px] font-medium ${active ? 'text-[#E11D48]' : 'text-zinc-500'}`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Subtle toast notification */}
      {toast && (
        <div className="fixed bottom-16 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
