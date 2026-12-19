import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  increment,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType, ADMIN_EMAIL } from './firebase';
import { cleanHandle, makeId } from './format';
import {
  GENERATED_MEDIA,
  type AdCampaign,
  type CommentItem,
  type CommunityPost,
  type EarningsEntry,
  type LiveChatMessage,
  type LiveStreamItem,
  type MembershipItem,
  type MonetizationApplication,
  type NotificationItem,
  type PlatformSettings,
  type PlaylistItem,
  type ReportItem,
  type SearchHistoryItem,
  type SubscriptionItem,
  type UserPrivateInfo,
  type UserProfile,
  type VideoInteraction,
  type VideoItem,
  type WithdrawalItem,
} from '../types';

export const DEFAULT_SETTINGS: PlatformSettings = {
  platformName: 'KinoFlow',
  tagline: 'Cinema-grade video, vertical shorts, and live creator broadcasts.',
  minSubscribers: 1000,
  minWatchHours: 4000,
  minShortsViews: 100000,
  creatorWatchSharePct: 55,
  creatorShortsSharePct: 45,
  minWithdrawalAmount: 50,
  maxShortDurationSec: 90,
  adFrequencyPerHour: 4,
  gateways: { stripe: true, razorpay: true, paypal: true, upi: true },
};

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users', user.uid, 'private', 'info');
  try {
    const snap = await getDoc(userRef);
    const isBootAdmin = user.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified;
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      return { ...existing, role: isBootAdmin ? 'admin' : existing.role };
    }
    const profile: UserProfile = {
      uid: user.uid,
      displayName: (user.displayName || 'Creator').slice(0, 80),
      handle: cleanHandle(user.displayName || user.email?.split('@')[0] || 'creator'),
      photoURL: user.photoURL || GENERATED_MEDIA.avatarMain,
      bannerURL: GENERATED_MEDIA.heroMountain,
      bio: 'Filmmaker & creator sharing stories on KinoFlow.',
      subscriberCount: 0,
      totalViews: 0,
      videoCount: 0,
      verified: false,
      role: 'user',
      monetizationStatus: 'none',
      accountPrivacy: 'public',
      status: 'active',
    };
    const priv: UserPrivateInfo = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      payoutMethod: 'none',
      kycStatus: 'unverified',
      notificationsEnabled: true,
      autoPlayNext: true,
    };
    const batch = writeBatch(db);
    batch.set(userRef, { ...profile, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(privRef, { ...priv, updatedAt: serverTimestamp() });
    await batch.commit();
    return { ...profile, role: isBootAdmin ? 'admin' : profile.role };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateUserProfile(uid: string, patch: Partial<Pick<UserProfile, 'displayName' | 'handle' | 'photoURL' | 'bannerURL' | 'bio' | 'accountPrivacy' | 'socialLinks'>>) {
  try {
    await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function getUserPrivate(uid: string): Promise<UserPrivateInfo | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`);
  }
}

export async function updateUserPrivate(uid: string, patch: Partial<UserPrivateInfo>) {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), { ...patch, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function fetchPublicVideos(max = 40): Promise<VideoItem[]> {
  try {
    const q = query(
      collection(db, 'videos'),
      where('visibility', '==', 'public'),
      where('status', '==', 'published'),
      limit(max),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VideoItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videos');
  }
}

export async function fetchCreatorVideos(creatorId: string): Promise<VideoItem[]> {
  try {
    const q = query(collection(db, 'videos'), where('creatorId', '==', creatorId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VideoItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videos');
  }
}

export async function fetchAllVideosAdmin(): Promise<VideoItem[]> {
  try {
    const q = query(collection(db, 'videos'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VideoItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videos');
  }
}

export async function createVideoDoc(video: Omit<VideoItem, 'createdAt' | 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'videos', video.id), {
      ...video,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${video.id}`);
  }
}

export async function updateVideoDoc(id: string, patch: Partial<VideoItem>): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', id), { ...patch, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${id}`);
  }
}

export async function deleteVideoDoc(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'videos', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${id}`);
  }
}

export async function recordVideoView(videoId: string) {
  try {
    await updateDoc(doc(db, 'videos', videoId), { views: increment(1), updatedAt: serverTimestamp() });
  } catch {
    // Non-critical if unauthenticated or restricted
  }
}

export async function getUserInteraction(videoId: string, userId: string): Promise<VideoInteraction | null> {
  const id = `${videoId}_${userId}`;
  try {
    const snap = await getDoc(doc(db, 'videoInteractions', id));
    return snap.exists() ? (snap.data() as VideoInteraction) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `videoInteractions/${id}`);
  }
}

export async function fetchUserInteractions(userId: string): Promise<VideoInteraction[]> {
  try {
    const q = query(collection(db, 'videoInteractions'), where('userId', '==', userId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VideoInteraction);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videoInteractions');
  }
}

export async function saveVideoInteraction(
  videoId: string,
  userId: string,
  patch: Partial<Pick<VideoInteraction, 'reaction' | 'saved' | 'watchLater' | 'progressSeconds'>>,
  prev?: VideoInteraction | null,
) {
  const id = `${videoId}_${userId}`;
  const ref = doc(db, 'videoInteractions', id);
  const next: VideoInteraction = {
    videoId,
    userId,
    reaction: patch.reaction ?? prev?.reaction ?? 'none',
    saved: patch.saved ?? prev?.saved ?? false,
    watchLater: patch.watchLater ?? prev?.watchLater ?? false,
    progressSeconds: patch.progressSeconds ?? prev?.progressSeconds ?? 0,
  };
  try {
    if (prev) {
      await updateDoc(ref, { ...next, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...next, updatedAt: serverTimestamp() });
    }
    if (patch.reaction && patch.reaction !== (prev?.reaction ?? 'none')) {
      const videoRef = doc(db, 'videos', videoId);
      const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (prev?.reaction === 'like') updates.likes = increment(-1);
      if (prev?.reaction === 'dislike') updates.dislikes = increment(-1);
      if (patch.reaction === 'like') updates.likes = increment(1);
      if (patch.reaction === 'dislike') updates.dislikes = increment(1);
      await updateDoc(videoRef, updates);
    }
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `videoInteractions/${id}`);
  }
}

export async function fetchComments(videoId: string): Promise<CommentItem[]> {
  try {
    const q = query(collection(db, 'videos', videoId, 'comments'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CommentItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `videos/${videoId}/comments`);
  }
}

export async function addComment(videoId: string, comment: Omit<CommentItem, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'videos', videoId, 'comments', comment.id), {
      ...comment,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'videos', videoId), { commentCount: increment(1), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videos/${videoId}/comments/${comment.id}`);
  }
}

export async function updateComment(videoId: string, commentId: string, patch: Partial<CommentItem>) {
  try {
    await updateDoc(doc(db, 'videos', videoId, 'comments', commentId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}/comments/${commentId}`);
  }
}

export async function deleteComment(videoId: string, commentId: string) {
  try {
    await deleteDoc(doc(db, 'videos', videoId, 'comments', commentId));
    await updateDoc(doc(db, 'videos', videoId), { commentCount: increment(-1), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${videoId}/comments/${commentId}`);
  }
}

export async function fetchSubscriptions(subscriberId: string): Promise<SubscriptionItem[]> {
  try {
    const q = query(collection(db, 'subscriptions'), where('subscriberId', '==', subscriberId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SubscriptionItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'subscriptions');
  }
}

export async function toggleSubscription(
  subscriber: UserProfile,
  creator: { uid: string; displayName: string; photoURL?: string },
  currentlySubscribed: boolean,
) {
  const id = `${subscriber.uid}_${creator.uid}`;
  const ref = doc(db, 'subscriptions', id);
  try {
    if (currentlySubscribed) {
      await deleteDoc(ref);
      await updateDoc(doc(db, 'users', creator.uid), { subscriberCount: increment(-1), updatedAt: serverTimestamp() }).catch(() => {});
      return false;
    }
    await setDoc(ref, {
      subscriberId: subscriber.uid,
      creatorId: creator.uid,
      creatorName: creator.displayName.slice(0, 80),
      creatorAvatar: creator.photoURL || '',
      notify: true,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', creator.uid), { subscriberCount: increment(1), updatedAt: serverTimestamp() }).catch(() => {});
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subscriptions/${id}`);
  }
}

export async function fetchPlaylists(ownerId: string): Promise<PlaylistItem[]> {
  try {
    const q = query(collection(db, 'playlists'), where('ownerId', '==', ownerId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PlaylistItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'playlists');
  }
}

export async function savePlaylist(playlist: Omit<PlaylistItem, 'createdAt' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'playlists', playlist.id), {
      ...playlist,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `playlists/${playlist.id}`);
  }
}

export async function updatePlaylist(id: string, patch: Partial<PlaylistItem>) {
  try {
    await updateDoc(doc(db, 'playlists', id), { ...patch, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `playlists/${id}`);
  }
}

export async function deletePlaylist(id: string) {
  try {
    await deleteDoc(doc(db, 'playlists', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `playlists/${id}`);
  }
}

export async function fetchCommunityPosts(): Promise<CommunityPost[]> {
  try {
    const q = query(collection(db, 'communityPosts'), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CommunityPost));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'communityPosts');
  }
}

export async function createCommunityPost(post: Omit<CommunityPost, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'communityPosts', post.id), { ...post, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityPosts/${post.id}`);
  }
}

export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  try {
    const q = query(collection(db, 'notifications'), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as NotificationItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function pushNotification(n: Omit<NotificationItem, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'notifications', n.id), { ...n, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${n.id}`);
  }
}

export async function markNotificationRead(id: string) {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function fetchLiveStreams(): Promise<LiveStreamItem[]> {
  try {
    const q = query(collection(db, 'liveStreams'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as LiveStreamItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'liveStreams');
  }
}

export async function createLiveStream(stream: Omit<LiveStreamItem, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'liveStreams', stream.id), { ...stream, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `liveStreams/${stream.id}`);
  }
}

export async function updateLiveStream(id: string, patch: Partial<LiveStreamItem>) {
  try {
    await updateDoc(doc(db, 'liveStreams', id), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `liveStreams/${id}`);
  }
}

export async function fetchLiveMessages(streamId: string): Promise<LiveChatMessage[]> {
  try {
    const q = query(collection(db, 'liveStreams', streamId, 'messages'), orderBy('createdAt', 'asc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as LiveChatMessage));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `liveStreams/${streamId}/messages`);
  }
}

export async function sendLiveMessage(streamId: string, msg: Omit<LiveChatMessage, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'liveStreams', streamId, 'messages', msg.id), { ...msg, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `liveStreams/${streamId}/messages/${msg.id}`);
  }
}

export async function fetchMemberships(userId: string): Promise<MembershipItem[]> {
  try {
    const q = query(collection(db, 'memberships'), where('memberId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MembershipItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'memberships');
  }
}

export async function createMembership(m: Omit<MembershipItem, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'memberships', m.id), { ...m, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `memberships/${m.id}`);
  }
}

export async function cancelMembership(id: string) {
  try {
    await updateDoc(doc(db, 'memberships', id), { status: 'cancelled' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `memberships/${id}`);
  }
}

export async function fetchMonetizationApps(creatorId?: string): Promise<MonetizationApplication[]> {
  try {
    const q = creatorId
      ? query(collection(db, 'monetizationApps'), where('creatorId', '==', creatorId), limit(20))
      : query(collection(db, 'monetizationApps'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MonetizationApplication));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'monetizationApps');
  }
}

export async function submitMonetizationApp(app: Omit<MonetizationApplication, 'createdAt' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'monetizationApps', app.id), {
      ...app,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `monetizationApps/${app.id}`);
  }
}

export async function reviewMonetizationApp(id: string, creatorId: string, status: 'approved' | 'rejected', reviewNote: string) {
  try {
    await updateDoc(doc(db, 'monetizationApps', id), { status, reviewNote, updatedAt: serverTimestamp() });
    await updateDoc(doc(db, 'users', creatorId), { monetizationStatus: status, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `monetizationApps/${id}`);
  }
}

export async function fetchEarningsLedger(creatorId?: string): Promise<EarningsEntry[]> {
  try {
    const q = creatorId
      ? query(collection(db, 'earningsLedger'), where('creatorId', '==', creatorId), limit(60))
      : query(collection(db, 'earningsLedger'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as EarningsEntry));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'earningsLedger');
  }
}

export async function addEarningsEntry(entry: Omit<EarningsEntry, 'createdAt'>) {
  try {
    await setDoc(doc(db, 'earningsLedger', entry.id), { ...entry, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `earningsLedger/${entry.id}`);
  }
}

export async function fetchWithdrawals(creatorId?: string): Promise<WithdrawalItem[]> {
  try {
    const q = creatorId
      ? query(collection(db, 'withdrawals'), where('creatorId', '==', creatorId), limit(40))
      : query(collection(db, 'withdrawals'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as WithdrawalItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'withdrawals');
  }
}

export async function requestWithdrawal(w: Omit<WithdrawalItem, 'createdAt' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'withdrawals', w.id), { ...w, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `withdrawals/${w.id}`);
  }
}

export async function updateWithdrawalStatus(id: string, status: WithdrawalItem['status'], receiptId?: string) {
  try {
    await updateDoc(doc(db, 'withdrawals', id), {
      status,
      ...(receiptId ? { receiptId } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${id}`);
  }
}

export async function fetchAdCampaigns(advertiserId?: string, publicActiveOnly = false): Promise<AdCampaign[]> {
  try {
    const q = publicActiveOnly
      ? query(collection(db, 'adCampaigns'), where('status', '==', 'active'), limit(15))
      : advertiserId
        ? query(collection(db, 'adCampaigns'), where('advertiserId', '==', advertiserId), limit(40))
        : query(collection(db, 'adCampaigns'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as AdCampaign));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adCampaigns');
  }
}

export async function saveAdCampaign(c: Omit<AdCampaign, 'createdAt' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'adCampaigns', c.id), { ...c, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `adCampaigns/${c.id}`);
  }
}

export async function updateAdCampaign(id: string, patch: Partial<AdCampaign>) {
  try {
    await updateDoc(doc(db, 'adCampaigns', id), { ...patch, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${id}`);
  }
}

export async function fetchReports(reporterId?: string): Promise<ReportItem[]> {
  try {
    const q = reporterId
      ? query(collection(db, 'reports'), where('reporterId', '==', reporterId), limit(30))
      : query(collection(db, 'reports'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function submitReport(r: Omit<ReportItem, 'createdAt' | 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'reports', r.id), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${r.id}`);
  }
}

export async function resolveReport(id: string, status: ReportItem['status'], resolution: string) {
  try {
    await updateDoc(doc(db, 'reports', id), { status, resolution, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${id}`);
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'config'));
    return snap.exists() ? (snap.data() as PlatformSettings) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function savePlatformSettings(settings: PlatformSettings) {
  try {
    await setDoc(doc(db, 'platformSettings', 'config'), { ...settings, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformSettings/config');
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), where('accountPrivacy', '==', 'public'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchSearchHistory(userId: string): Promise<SearchHistoryItem[]> {
  try {
    const q = query(collection(db, 'searchHistory'), where('userId', '==', userId), limit(12));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SearchHistoryItem));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'searchHistory');
  }
}

export async function saveSearchQuery(userId: string, qText: string) {
  const clean = qText.trim().slice(0, 120);
  if (!clean) return;
  const id = makeId('sh');
  try {
    await setDoc(doc(db, 'searchHistory', id), { id, userId, query: clean, createdAt: serverTimestamp() });
  } catch {
    // non-fatal
  }
}

/**
 * Explicit user/admin action to seed <= 9 editorial sample records once (never auto-run on mount).
 */
export async function seedEditorialCatalog(user: UserProfile): Promise<void> {
  const batch = writeBatch(db);
  const sampleVideos: Omit<VideoItem, 'createdAt' | 'updatedAt'>[] = [
    {
      id: 'vid_alpine_horizon',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Above the Cloudline: 72 Hours Shooting 6K Alpine Cinema',
      description: 'Field notes from three high-altitude bivouacs across the Bernese Oberland. Covering dynamic range grading, wind-shielded foley audio, and golden-hour drone flight paths.',
      kind: 'video',
      category: 'Cinematography',
      tags: ['cinematography', 'documentary', 'filmmaking', 'alps'],
      thumbnailUrl: GENERATED_MEDIA.heroMountain,
      videoUrl: '',
      duration: 842,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: false,
      status: 'published',
      processingProgress: 100,
      views: 128400,
      likes: 9420,
      dislikes: 112,
      commentCount: 2,
      watchTimeSeconds: 614200,
      chapters: [
        { time: 0, title: 'Basecamp Gear Check' },
        { time: 185, title: 'Ridge Ascent & Light Meter' },
        { time: 430, title: 'Golden Hour Aerial Run' },
        { time: 670, title: 'Color Grading Breakdown' },
      ],
    },
    {
      id: 'vid_modular_desk',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Designing a Quiet Studio Desk for Sound & Lens Work',
      description: 'Acoustic isolation, tactile analog controllers, waveform monitoring, and cable discipline for an independent hardware and editing workspace.',
      kind: 'video',
      category: 'Technology',
      tags: ['studio', 'hardware', 'synth', 'audio'],
      thumbnailUrl: GENERATED_MEDIA.techStudio,
      videoUrl: '',
      duration: 614,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: false,
      status: 'published',
      processingProgress: 100,
      views: 84210,
      likes: 6190,
      dislikes: 88,
      commentCount: 0,
      watchTimeSeconds: 322900,
      chapters: [
        { time: 0, title: 'Desk Geometry & Acoustics' },
        { time: 210, title: 'Analog Patching Workflow' },
        { time: 455, title: 'Reference Monitor Calibration' },
      ],
    },
    {
      id: 'vid_analog_session',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Midnight Analog Session — Live Juno & Tape Loops',
      description: 'Single-take studio performance recorded straight to quarter-inch tape using vintage polyphonic synthesizers and warm room mics.',
      kind: 'video',
      category: 'Music',
      tags: ['music', 'synthesizer', 'live session', 'analog'],
      thumbnailUrl: GENERATED_MEDIA.musicLive,
      videoUrl: '',
      duration: 496,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: true,
      status: 'published',
      processingProgress: 100,
      views: 215800,
      likes: 18400,
      dislikes: 140,
      commentCount: 0,
      watchTimeSeconds: 891400,
      chapters: [
        { time: 0, title: 'Tape Loop Warmup' },
        { time: 160, title: 'Arpeggiator Movement II' },
        { time: 340, title: 'Ambient Outro' },
      ],
    },
    {
      id: 'vid_ramen_craft',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Eighteen Hours to One Bowl: The Discipline of Dashi',
      description: 'Inside a quiet eight-seat counter where temperature, ceramic weight, and roasted kombu extraction define every evening service.',
      kind: 'video',
      category: 'Food & Culinary',
      tags: ['culinary', 'documentary', 'ramen', 'craft'],
      thumbnailUrl: GENERATED_MEDIA.cookingChef,
      videoUrl: '',
      duration: 735,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: false,
      status: 'published',
      processingProgress: 100,
      views: 176300,
      likes: 14250,
      dislikes: 94,
      commentCount: 0,
      watchTimeSeconds: 742000,
    },
    {
      id: 'short_osaka_carve',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Rain-Slicked Dusk Carve Through Shinsekai',
      description: 'Handheld 24mm street run right after the evening rain cleared. #skate #osaka #cinema',
      kind: 'short',
      category: 'Sports',
      tags: ['skate', 'osaka', 'street'],
      thumbnailUrl: GENERATED_MEDIA.shortSkate,
      videoUrl: '',
      duration: 38,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: false,
      status: 'published',
      processingProgress: 100,
      views: 342100,
      likes: 28900,
      dislikes: 210,
      commentCount: 0,
      watchTimeSeconds: 184000,
      soundTrack: 'Original Audio · Evening Lanterns',
    },
    {
      id: 'short_broth_pour',
      creatorId: user.uid,
      creatorName: user.displayName,
      creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
      title: 'Steam & Ceramic: The Final Broth Pour',
      description: 'Slow-motion overhead shot at 120fps with warm tungsten key light. #food #shorts',
      kind: 'short',
      category: 'Food & Culinary',
      tags: ['ramen', 'food', 'slowmo'],
      thumbnailUrl: GENERATED_MEDIA.cookingChef,
      videoUrl: '',
      duration: 24,
      visibility: 'public',
      language: 'English',
      audience: 'all',
      ageRestricted: false,
      copyrightDeclared: true,
      commentsEnabled: true,
      isPremiere: false,
      status: 'published',
      processingProgress: 100,
      views: 198400,
      likes: 16200,
      dislikes: 74,
      commentCount: 0,
      watchTimeSeconds: 95000,
      soundTrack: 'Counter Acoustics · Original',
    },
  ];

  sampleVideos.forEach((v) => {
    batch.set(doc(db, 'videos', v.id), { ...v, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });

  batch.set(doc(db, 'liveStreams', 'live_studio_session'), {
    id: 'live_studio_session',
    creatorId: user.uid,
    creatorName: user.displayName,
    creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
    title: 'Late Night Color Grading & Live Synth Q&A',
    description: 'Walkthrough of live HDR grading curves, LUT construction, and answering creator workflow questions in real time.',
    thumbnailUrl: GENERATED_MEDIA.musicLive,
    category: 'Music',
    status: 'live',
    viewerCount: 412,
    peakViewers: 685,
    likeCount: 1290,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'communityPosts', 'post_autumn_series'), {
    id: 'post_autumn_series',
    creatorId: user.uid,
    creatorName: user.displayName,
    creatorAvatar: user.photoURL || GENERATED_MEDIA.avatarMain,
    kind: 'poll',
    text: 'Which behind-the-scenes breakdown should drop first next week?',
    pollOptions: [
      { label: 'Alpine drone exposure & ND filters', votes: 148 },
      { label: 'Analog tape loop signal routing', votes: 214 },
      { label: 'Documentary sound mixing on location', votes: 176 },
    ],
    likes: 86,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'adCampaigns', 'camp_kino_pro'), {
    id: 'camp_kino_pro',
    advertiserId: user.uid,
    advertiserName: 'Lumiere Optics',
    title: 'Prime Cinema Lenses — Autumn Rental Offer',
    format: 'skippable',
    creativeUrl: GENERATED_MEDIA.techStudio,
    targetUrl: 'https://example.com',
    targetCategory: 'Cinematography',
    budget: 2500,
    spent: 428.5,
    cpmRate: 8.5,
    cpcRate: 0.95,
    impressions: 50410,
    clicks: 1180,
    conversions: 94,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}
