export type PageRoute =
  | 'home'
  | 'explore'
  | 'trending'
  | 'shorts'
  | 'watch'
  | 'search'
  | 'channel'
  | 'studio'
  | 'upload'
  | 'analytics'
  | 'monetization'
  | 'earnings'
  | 'memberships'
  | 'notifications'
  | 'history'
  | 'playlists'
  | 'liked'
  | 'settings'
  | 'admin'
  | 'advertiser'
  | 'live'
  | 'legal';

export type LegalTab = 'privacy' | 'terms' | 'guidelines';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoURL?: string;
  bannerURL?: string;
  bio?: string;
  socialLinks?: {
    website?: string;
    x?: string;
    instagram?: string;
    youtube?: string;
  };
  subscriberCount: number;
  totalViews: number;
  videoCount: number;
  verified: boolean;
  role: 'user' | 'creator' | 'moderator' | 'admin';
  monetizationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  accountPrivacy: 'public' | 'private';
  status: 'active' | 'suspended' | 'banned';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  payoutMethod: 'none' | 'upi' | 'bank' | 'paypal' | 'stripe';
  payoutHandle?: string;
  kycStatus: 'unverified' | 'pending' | 'verified';
  notificationsEnabled: boolean;
  autoPlayNext: boolean;
  blockedUsers?: string[];
  updatedAt?: unknown;
}

export interface VideoChapter {
  time: number;
  title: string;
}

export interface SubtitleTrack {
  lang: string;
  label: string;
  url: string;
}

export interface VideoItem {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  title: string;
  description?: string;
  kind: 'video' | 'short';
  category: string;
  tags?: string[];
  thumbnailUrl?: string;
  videoUrl?: string;
  hlsUrl?: string;
  duration: number;
  visibility: 'public' | 'unlisted' | 'private';
  language?: string;
  audience?: 'all' | 'kids' | 'mature';
  ageRestricted?: boolean;
  copyrightDeclared?: boolean;
  commentsEnabled?: boolean;
  isPremiere?: boolean;
  scheduledAt?: string;
  status: 'processing' | 'published' | 'rejected' | 'removed';
  processingProgress?: number;
  views: number;
  likes: number;
  dislikes: number;
  commentCount: number;
  watchTimeSeconds?: number;
  chapters?: VideoChapter[];
  subtitles?: SubtitleTrack[];
  soundTrack?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  parentId?: string;
  text: string;
  likes: number;
  pinned: boolean;
  creatorHeart: boolean;
  createdAt?: unknown;
}

export interface VideoInteraction {
  videoId: string;
  userId: string;
  reaction: 'like' | 'dislike' | 'none';
  saved: boolean;
  watchLater: boolean;
  progressSeconds: number;
  updatedAt?: unknown;
}

export interface SubscriptionItem {
  subscriberId: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  notify: boolean;
  createdAt?: unknown;
}

export interface PlaylistItem {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  visibility: 'public' | 'private';
  videoIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityPost {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  kind: 'text' | 'image' | 'poll';
  text: string;
  imageUrl?: string;
  pollOptions?: { label: string; votes: number }[];
  likes: number;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'subscriber' | 'upload' | 'comment' | 'reply' | 'live' | 'monetization' | 'payment' | 'system';
  title: string;
  body: string;
  linkView?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface LiveStreamItem {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatar?: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  category: string;
  status: 'live' | 'scheduled' | 'ended';
  viewerCount: number;
  peakViewers: number;
  likeCount: number;
  scheduledFor?: string;
  replayVideoId?: string;
  createdAt?: unknown;
}

export interface LiveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  text: string;
  isSuperChat: boolean;
  amount: number;
  currency?: string;
  createdAt?: unknown;
}

export interface MembershipItem {
  id: string;
  memberId: string;
  memberName: string;
  creatorId: string;
  creatorName: string;
  tierName: string;
  monthlyPrice: number;
  status: 'active' | 'cancelled';
  createdAt?: unknown;
}

export interface MonetizationApplication {
  id: string;
  creatorId: string;
  creatorName: string;
  subscribers: number;
  watchHours: number;
  shortsViews: number;
  payoutMethod: 'upi' | 'bank' | 'paypal' | 'stripe';
  payoutDetails: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EarningsEntry {
  id: string;
  creatorId: string;
  source: 'watch_ads' | 'shorts_ads' | 'membership' | 'super_chat' | 'donation';
  grossAmount: number;
  platformSharePct: number;
  creatorAmount: number;
  impressions?: number;
  cpm?: number;
  status: 'pending' | 'approved' | 'paid';
  description: string;
  createdAt?: unknown;
}

export interface WithdrawalItem {
  id: string;
  creatorId: string;
  creatorName: string;
  amount: number;
  method: 'upi' | 'bank' | 'paypal' | 'stripe';
  accountRef: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  receiptId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdCampaign {
  id: string;
  advertiserId: string;
  advertiserName: string;
  title: string;
  format: 'skippable' | 'non_skippable' | 'display' | 'banner' | 'in_feed' | 'shorts_feed';
  creativeUrl?: string;
  targetUrl?: string;
  targetCategory?: string;
  budget: number;
  spent: number;
  cpmRate: number;
  cpcRate: number;
  impressions: number;
  clicks: number;
  conversions: number;
  status: 'active' | 'paused' | 'completed' | 'pending';
  startDate?: string;
  endDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'video' | 'comment' | 'user' | 'copyright';
  targetId: string;
  targetTitle: string;
  reason: string;
  details?: string;
  evidenceUrl?: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  platformName: string;
  tagline: string;
  minSubscribers: number;
  minWatchHours: number;
  minShortsViews: number;
  creatorWatchSharePct: number;
  creatorShortsSharePct: number;
  minWithdrawalAmount: number;
  maxShortDurationSec: number;
  adFrequencyPerHour: number;
  gateways?: {
    stripe: boolean;
    razorpay: boolean;
    paypal: boolean;
    upi: boolean;
  };
  updatedAt?: unknown;
}

export interface SearchHistoryItem {
  id: string;
  userId: string;
  query: string;
  createdAt?: unknown;
}

export const CATEGORIES = [
  'All',
  'Cinematography',
  'Technology',
  'Music',
  'Gaming',
  'Education',
  'Food & Culinary',
  'Sports',
  'News',
  'Lifestyle',
  'Entertainment',
] as const;

export const GENERATED_MEDIA = {
  heroMountain: '/src/assets/images/hero_cinematography_1797673131617.jpg',
  techStudio: '/src/assets/images/thumb_tech_studio_1797673129703.jpg',
  musicLive: '/src/assets/images/thumb_music_live_1797673129673.jpg',
  cookingChef: '/src/assets/images/thumb_cooking_chef_1797673132106.jpg',
  shortSkate: '/src/assets/images/short_urban_skate_1797673130361.jpg',
  avatarMain: '/src/assets/images/avatar_creator_main_1797673133926.jpg',
};
