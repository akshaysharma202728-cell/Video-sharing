import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Megaphone,
  Pause,
  Play,
  Check,
  X,
  Plus,
} from 'lucide-react';
import {
  CATEGORIES,
  GENERATED_MEDIA,
  type AdCampaign,
  type MonetizationApplication,
  type PlatformSettings,
  type ReportItem,
  type UserProfile,
  type VideoItem,
  type WithdrawalItem,
} from '../types';
import { formatCount, formatCurrency, makeId } from '../lib/format';
import {
  fetchAdCampaigns,
  fetchAllUsersAdmin,
  fetchAllVideosAdmin,
  fetchMonetizationApps,
  fetchReports,
  fetchWithdrawals,
  resolveReport,
  reviewMonetizationApp,
  saveAdCampaign,
  savePlatformSettings,
  updateAdCampaign,
  updateVideoDoc,
  updateWithdrawalStatus,
} from '../lib/dataService';

interface AdvertiserViewProps {
  currentUser: UserProfile | null;
  onRequireAuth: () => void;
  onToast: (msg: string) => void;
}

export const AdvertiserDashboard: React.FC<AdvertiserViewProps> = ({
  currentUser,
  onRequireAuth,
  onToast,
}) => {
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [title, setTitle] = useState('');
  const [format, setFormat] = useState<AdCampaign['format']>('skippable');
  const [targetCategory, setTargetCategory] = useState('Cinematography');
  const [targetUrl, setTargetUrl] = useState('https://example.com');
  const [budget, setBudget] = useState(500);
  const [cpmRate, setCpmRate] = useState(7.5);
  const [cpcRate, setCpcRate] = useState(0.85);
  const [creating, setCreating] = useState(false);

  const load = () => {
    if (!currentUser) return;
    const isAdm = currentUser.role === 'admin';
    void fetchAdCampaigns(isAdm ? undefined : currentUser.uid).then(setCampaigns).catch(() => setCampaigns([]));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center space-y-4">
        <Megaphone className="w-10 h-10 mx-auto text-[#E11D48]" />
        <h1 className="text-2xl font-semibold font-display">Advertiser Manager</h1>
        <p className="text-sm text-zinc-500">Sign in to launch and track video, Shorts, and display ad campaigns.</p>
        <button type="button" onClick={onRequireAuth} className="px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium">
          Sign in with Google
        </button>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      const c: Omit<AdCampaign, 'createdAt' | 'updatedAt'> = {
        id: makeId('ad'),
        advertiserId: currentUser.uid,
        advertiserName: currentUser.displayName,
        title: title.trim(),
        format,
        creativeUrl: GENERATED_MEDIA.techStudio,
        targetUrl: targetUrl.trim(),
        targetCategory,
        budget: Number(budget),
        spent: 0,
        cpmRate: Number(cpmRate),
        cpcRate: Number(cpcRate),
        impressions: 0,
        clicks: 0,
        conversions: 0,
        status: 'active',
      };
      await saveAdCampaign(c);
      setTitle('');
      load();
      onToast('Ad campaign launched.');
    } catch {
      onToast('Could not create campaign.');
    } finally {
      setCreating(false);
    }
  };

  const toggleStatus = async (c: AdCampaign) => {
    const next = c.status === 'active' ? 'paused' : 'active';
    try {
      await updateAdCampaign(c.id, { status: next });
      setCampaigns((prev) => prev.map((x) => (x.id === c.id ? { ...x, status: next } : x)));
    } catch {
      onToast('Could not update campaign.');
    }
  };

  const totalSpend = campaigns.reduce((s, c) => s + c.spent, 0);
  const totalImps = campaigns.reduce((s, c) => s + c.impressions, 0);
  const totalClicks = campaigns.reduce((s, c) => s + c.clicks, 0);
  const ctr = totalImps > 0 ? (totalClicks / totalImps) * 100 : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold font-display">Advertiser Dashboard</h1>
        <p className="text-sm text-zinc-500">Manage skippable, non-skippable, banner, in-feed, and Shorts campaigns.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active campaigns', value: String(campaigns.filter((c) => c.status === 'active').length) },
          { label: 'Total impressions', value: formatCount(totalImps) },
          { label: 'Total clicks', value: `${formatCount(totalClicks)} (${ctr.toFixed(2)}% CTR)` },
          { label: 'Total spent', value: formatCurrency(totalSpend) },
        ].map((k) => (
          <div key={k.label} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
            <p className="text-xs text-zinc-500">{k.label}</p>
            <p className="text-xl font-mono font-semibold tabular-nums mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleCreate} className="lg:col-span-4 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-3 h-fit">
          <h2 className="text-sm font-semibold inline-flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#E11D48]" /> New ad campaign
          </h2>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Campaign title" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <select value={format} onChange={(e) => setFormat(e.target.value as AdCampaign['format'])} className="px-2.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs">
              <option value="skippable">Skippable video</option>
              <option value="non_skippable">Non-skippable video</option>
              <option value="shorts_feed">Shorts feed ad</option>
              <option value="in_feed">In-feed ad</option>
              <option value="display">Display ad</option>
              <option value="banner">Banner ad</option>
            </select>
            <select value={targetCategory} onChange={(e) => setTargetCategory(e.target.value)} className="px-2.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs">
              {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="Destination URL" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs" />
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-zinc-500">Budget ($)</label>
              <input type="number" min={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-[11px] text-zinc-500">CPM ($)</label>
              <input type="number" step="0.1" min={0.5} value={cpmRate} onChange={(e) => setCpmRate(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-[11px] text-zinc-500">CPC ($)</label>
              <input type="number" step="0.05" min={0.1} value={cpcRate} onChange={(e) => setCpcRate(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono tabular-nums" />
            </div>
          </div>
          <button type="submit" disabled={creating} className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C] disabled:opacity-50">
            Launch campaign
          </button>
        </form>

        <div className="lg:col-span-8 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 text-sm font-semibold">Campaign ledger</div>
          {campaigns.length === 0 ? (
            <p className="p-10 text-center text-sm text-zinc-500">No ad campaigns created yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left px-4 py-2.5">Campaign</th>
                    <th className="text-left px-4 py-2.5">Format</th>
                    <th className="text-right px-4 py-2.5">Impr.</th>
                    <th className="text-right px-4 py-2.5">Clicks</th>
                    <th className="text-right px-4 py-2.5">Spend / Budget</th>
                    <th className="text-right px-4 py-2.5">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-medium max-w-[220px] truncate">{c.title}</td>
                      <td className="px-4 py-3 capitalize text-zinc-500">{c.format.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCount(c.impressions)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCount(c.clicks)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCurrency(c.spent)} / {formatCurrency(c.budget)}</td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => toggleStatus(c)} className="inline-flex items-center gap-1 text-xs font-medium hover:text-[#E11D48]">
                          {c.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          {c.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdminDashboardProps {
  currentUser: UserProfile | null;
  settings: PlatformSettings;
  onSettingsUpdated: (s: PlatformSettings) => void;
  onSeedCatalog: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  settings,
  onSettingsUpdated,
  onSeedCatalog,
  onToast,
}) => {
  const [tab, setTab] = useState<'overview' | 'users' | 'videos' | 'monetization' | 'withdrawals' | 'reports' | 'settings'>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [apps, setApps] = useState<MonetizationApplication[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [draftSettings, setDraftSettings] = useState<PlatformSettings>(settings);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const loadAll = () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    void fetchAllUsersAdmin().then(setUsers).catch(() => {});
    void fetchAllVideosAdmin().then(setVideos).catch(() => {});
    void fetchMonetizationApps().then(setApps).catch(() => {});
    void fetchWithdrawals().then(setWithdrawals).catch(() => {});
    void fetchReports().then(setReports).catch(() => {});
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center space-y-3">
        <ShieldCheck className="w-10 h-10 mx-auto text-zinc-400" />
        <h1 className="text-xl font-semibold font-display">Administrator access required</h1>
        <p className="text-sm text-zinc-500">Sign in with the configured platform administrator account to open the control panel.</p>
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await savePlatformSettings(draftSettings);
      onSettingsUpdated(draftSettings);
      onToast('Platform configuration saved.');
    } catch {
      onToast('Could not save settings.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold font-display">Admin Control Panel</h1>
          <p className="text-sm text-zinc-500">Moderation, monetization approvals, payouts, copyright queue, and platform configuration.</p>
        </div>
        <button type="button" onClick={onSeedCatalog} className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:border-[#E11D48]">
          Seed sample catalog
        </button>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-zinc-200 dark:border-zinc-800">
        {([
          { id: 'overview', label: 'Overview' },
          { id: 'users', label: `Users (${users.length})` },
          { id: 'videos', label: `Videos (${videos.length})` },
          { id: 'monetization', label: `Monetization (${apps.length})` },
          { id: 'withdrawals', label: `Withdrawals (${withdrawals.length})` },
          { id: 'reports', label: `Reports (${reports.length})` },
          { id: 'settings', label: 'Platform Settings' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === t.id ? 'border-[#E11D48] text-[#111318] dark:text-white' : 'border-transparent text-zinc-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Public creators', value: String(users.length) },
            { label: 'Published videos', value: String(videos.filter((v) => v.status === 'published').length) },
            { label: 'Pending payouts', value: String(withdrawals.filter((w) => w.status === 'pending').length) },
            { label: 'Open reports / claims', value: String(reports.filter((r) => r.status === 'open').length) },
          ].map((k) => (
            <div key={k.label} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
              <p className="text-xs text-zinc-500">{k.label}</p>
              <p className="text-2xl font-mono font-semibold tabular-nums mt-1">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="text-left px-4 py-2.5">Creator</th>
                <th className="text-left px-4 py-2.5">Handle</th>
                <th className="text-left px-4 py-2.5">Role</th>
                <th className="text-left px-4 py-2.5">Monetization</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="px-4 py-3 font-medium">{u.displayName}</td>
                  <td className="px-4 py-3 text-zinc-500">@{u.handle}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3 capitalize">{u.monetizationStatus}</td>
                  <td className="px-4 py-3 capitalize">{u.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'videos' && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="text-left px-4 py-2.5">Title</th>
                <th className="text-left px-4 py-2.5">Creator</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-right px-4 py-2.5">Moderation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {videos.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3 font-medium max-w-[300px] truncate">{v.title}</td>
                  <td className="px-4 py-3 text-zinc-500">{v.creatorName}</td>
                  <td className="px-4 py-3 capitalize">{v.status}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={async () => { await updateVideoDoc(v.id, { status: 'published' }); loadAll(); onToast('Video approved'); }} className="text-emerald-600 hover:underline">Approve</button>
                    <button type="button" onClick={async () => { await updateVideoDoc(v.id, { status: 'removed' }); loadAll(); onToast('Video removed'); }} className="text-rose-500 hover:underline">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'monetization' && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-x-auto">
          {apps.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">No monetization applications in queue.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left px-4 py-2.5">Creator</th>
                  <th className="text-left px-4 py-2.5">Payout</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {apps.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium">{a.creatorName}</td>
                    <td className="px-4 py-3">{a.payoutMethod.toUpperCase()} · {a.payoutDetails}</td>
                    <td className="px-4 py-3 capitalize">{a.status}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button type="button" onClick={async () => { await reviewMonetizationApp(a.id, a.creatorId, 'approved', 'Approved by admin'); loadAll(); onToast('Monetization approved'); }} className="inline-flex items-center gap-1 text-emerald-600"><Check className="w-3.5 h-3.5" /> Approve</button>
                      <button type="button" onClick={async () => { await reviewMonetizationApp(a.id, a.creatorId, 'rejected', 'Does not yet meet criteria'); loadAll(); onToast('Monetization rejected'); }} className="inline-flex items-center gap-1 text-rose-500"><X className="w-3.5 h-3.5" /> Reject</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-x-auto">
          {withdrawals.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">No withdrawal requests yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left px-4 py-2.5">Creator</th>
                  <th className="text-right px-4 py-2.5">Amount</th>
                  <th className="text-left px-4 py-2.5">Method</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-3 font-medium">{w.creatorName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatCurrency(w.amount)}</td>
                    <td className="px-4 py-3">{w.method.toUpperCase()} · {w.accountRef}</td>
                    <td className="px-4 py-3 capitalize">{w.status}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button type="button" onClick={async () => { await updateWithdrawalStatus(w.id, 'paid', `RCPT-${Date.now().toString(36).toUpperCase()}`); loadAll(); onToast('Marked paid'); }} className="text-emerald-600 hover:underline">Mark paid</button>
                      <button type="button" onClick={async () => { await updateWithdrawalStatus(w.id, 'rejected'); loadAll(); onToast('Rejected'); }} className="text-rose-500 hover:underline">Reject</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-x-auto">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">Moderation & copyright queue is clear.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="text-left px-4 py-2.5">Type</th>
                  <th className="text-left px-4 py-2.5">Target</th>
                  <th className="text-left px-4 py-2.5">Reason</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-right px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 capitalize">{r.targetType}</td>
                    <td className="px-4 py-3 font-medium max-w-[240px] truncate">{r.targetTitle}</td>
                    <td className="px-4 py-3 text-zinc-500">{r.reason}</td>
                    <td className="px-4 py-3 capitalize">{r.status}</td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button type="button" onClick={async () => { await resolveReport(r.id, 'resolved', 'Reviewed and resolved'); loadAll(); onToast('Report resolved'); }} className="text-emerald-600 hover:underline">Resolve</button>
                      <button type="button" onClick={async () => { await resolveReport(r.id, 'dismissed', 'No policy violation found'); loadAll(); onToast('Report dismissed'); }} className="text-zinc-500 hover:underline">Dismiss</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="max-w-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold font-display">Platform Branding & Monetization Policy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-500">Platform Name</label>
              <input value={draftSettings.platformName} onChange={(e) => setDraftSettings({ ...draftSettings, platformName: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
            <div>
              <label className="text-xs text-zinc-500">Max Short Duration (sec)</label>
              <input type="number" min={15} max={180} value={draftSettings.maxShortDurationSec} onChange={(e) => setDraftSettings({ ...draftSettings, maxShortDurationSec: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-xs text-zinc-500">Creator Watch Ad Share (%)</label>
              <input type="number" min={0} max={95} value={draftSettings.creatorWatchSharePct} onChange={(e) => setDraftSettings({ ...draftSettings, creatorWatchSharePct: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-xs text-zinc-500">Creator Shorts Ad Share (%)</label>
              <input type="number" min={0} max={95} value={draftSettings.creatorShortsSharePct} onChange={(e) => setDraftSettings({ ...draftSettings, creatorShortsSharePct: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-xs text-zinc-500">Min Subscribers Eligibility</label>
              <input type="number" min={0} value={draftSettings.minSubscribers} onChange={(e) => setDraftSettings({ ...draftSettings, minSubscribers: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="text-xs text-zinc-500">Min Withdrawal ($)</label>
              <input type="number" min={1} value={draftSettings.minWithdrawalAmount} onChange={(e) => setDraftSettings({ ...draftSettings, minWithdrawalAmount: Number(e.target.value) })} className="w-full mt-1 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
            </div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]">
            Save settings
          </button>
        </form>
      )}
    </div>
  );
};
