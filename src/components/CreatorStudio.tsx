import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Trash2, Eye, CheckCircle2, Clock, AlertCircle, DollarSign } from 'lucide-react';
import type {
  EarningsEntry,
  MonetizationApplication,
  PlatformSettings,
  UserProfile,
  VideoItem,
  WithdrawalItem,
} from '../types';
import { formatCount, formatCurrency, formatRelativeTime, makeId } from '../lib/format';
import {
  deleteVideoDoc,
  fetchEarningsLedger,
  fetchMonetizationApps,
  fetchWithdrawals,
  requestWithdrawal,
  submitMonetizationApp,
  updateVideoDoc,
} from '../lib/dataService';

interface CreatorStudioProps {
  currentUser: UserProfile | null;
  myVideos: VideoItem[];
  settings: PlatformSettings;
  initialTab?: 'overview' | 'content' | 'analytics' | 'monetization' | 'earnings';
  onRequireAuth: () => void;
  onRefreshVideos: () => void;
  onOpenUpload: () => void;
  onToast: (msg: string) => void;
}

export const CreatorStudio: React.FC<CreatorStudioProps> = ({
  currentUser,
  myVideos,
  settings,
  initialTab = 'overview',
  onRequireAuth,
  onRefreshVideos,
  onOpenUpload,
  onToast,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [range, setRange] = useState<'7d' | '28d' | '90d'>('28d');
  const [ledger, setLedger] = useState<EarningsEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [apps, setApps] = useState<MonetizationApplication[]>([]);

  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'bank' | 'paypal' | 'stripe'>('upi');
  const [payoutDetails, setPayoutDetails] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState(50);
  const [withdrawRef, setWithdrawRef] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!currentUser) return;
    void fetchEarningsLedger(currentUser.uid).then(setLedger).catch(() => setLedger([]));
    void fetchWithdrawals(currentUser.uid).then(setWithdrawals).catch(() => setWithdrawals([]));
    void fetchMonetizationApps(currentUser.uid).then(setApps).catch(() => setApps([]));
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center space-y-4">
        <DollarSign className="w-10 h-10 mx-auto text-[#E11D48]" />
        <h1 className="text-2xl font-semibold font-display">Creator Studio</h1>
        <p className="text-sm text-zinc-500">Sign in to view analytics, manage uploads, apply for monetization, and track earnings.</p>
        <button type="button" onClick={onRequireAuth} className="px-5 py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium">
          Sign in with Google
        </button>
      </div>
    );
  }

  const totalViews = myVideos.reduce((acc, v) => acc + (v.views || 0), 0);
  const watchHours = myVideos.reduce((acc, v) => acc + (v.watchTimeSeconds || 0) / 3600, 0);
  const shortsViews = myVideos.filter((v) => v.kind === 'short').reduce((acc, v) => acc + (v.views || 0), 0);

  const pendingEarnings = ledger.filter((e) => e.status === 'pending').reduce((s, e) => s + e.creatorAmount, 0);
  const approvedEarnings = ledger.filter((e) => e.status === 'approved').reduce((s, e) => s + e.creatorAmount, 0);
  const paidEarnings = ledger.filter((e) => e.status === 'paid').reduce((s, e) => s + e.creatorAmount, 0);
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending' || w.status === 'approved').reduce((s, w) => s + w.amount, 0);
  const withdrawable = Math.max(0, approvedEarnings - pendingWithdrawals);

  const avgCpm = ledger.length
    ? ledger.reduce((s, e) => s + (e.cpm || 0), 0) / Math.max(1, ledger.filter((e) => e.cpm).length)
    : 0;
  const rpm = totalViews > 0 ? ((pendingEarnings + approvedEarnings + paidEarnings) / totalViews) * 1000 : 0;

  const mult = range === '7d' ? 0.25 : range === '90d' ? 2.4 : 1;
  const chartData = [
    { day: 'W1', views: Math.round(totalViews * 0.14 * mult), retention: 62 },
    { day: 'W2', views: Math.round(totalViews * 0.22 * mult), retention: 65 },
    { day: 'W3', views: Math.round(totalViews * 0.28 * mult), retention: 68 },
    { day: 'W4', views: Math.round(totalViews * 0.36 * mult), retention: 71 },
  ];
  const trafficData = [
    { source: 'Home Feed', share: 42 },
    { source: 'Search', share: 24 },
    { source: 'Shorts Shelf', share: 19 },
    { source: 'Suggested', share: 15 },
  ];

  const handleVisibilityToggle = async (v: VideoItem) => {
    const next = v.visibility === 'public' ? 'unlisted' : 'public';
    try {
      await updateVideoDoc(v.id, { visibility: next });
      onRefreshVideos();
      onToast(`Visibility updated to ${next}.`);
    } catch {
      onToast('Could not update visibility.');
    }
  };

  const handleDelete = async (v: VideoItem) => {
    try {
      await deleteVideoDoc(v.id);
      onRefreshVideos();
      onToast('Video deleted.');
    } catch {
      onToast('Could not delete video.');
    }
  };

  const handleApplyMonetization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutDetails.trim()) {
      onToast('Please enter your payout handle or account reference.');
      return;
    }
    try {
      const app: Omit<MonetizationApplication, 'createdAt' | 'updatedAt'> = {
        id: makeId('mon'),
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        subscribers: currentUser.subscriberCount,
        watchHours: Number(watchHours.toFixed(1)),
        shortsViews,
        payoutMethod,
        payoutDetails: payoutDetails.trim(),
        status: 'pending',
      };
      await submitMonetizationApp(app);
      setApps((prev) => [{ ...app, createdAt: Date.now() }, ...prev]);
      setPayoutDetails('');
      onToast('Monetization application submitted for admin review.');
    } catch {
      onToast('Could not submit monetization application.');
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (withdrawAmt < settings.minWithdrawalAmount) {
      onToast(`Minimum withdrawal is ${formatCurrency(settings.minWithdrawalAmount)}.`);
      return;
    }
    if (withdrawAmt > withdrawable) {
      onToast('Insufficient approved withdrawable balance.');
      return;
    }
    if (!withdrawRef.trim()) {
      onToast('Enter your payout destination.');
      return;
    }
    try {
      const w: Omit<WithdrawalItem, 'createdAt' | 'updatedAt'> = {
        id: makeId('wdr'),
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        amount: Number(withdrawAmt),
        method: payoutMethod,
        accountRef: withdrawRef.trim(),
        status: 'pending',
      };
      await requestWithdrawal(w);
      setWithdrawals((prev) => [{ ...w, createdAt: Date.now() }, ...prev]);
      setWithdrawRef('');
      onToast('Withdrawal request submitted.');
    } catch {
      onToast('Could not request withdrawal.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold font-display">Creator Studio</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {currentUser.displayName} · @{currentUser.handle} · {formatCount(currentUser.subscriberCount)} subscribers
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenUpload}
            className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C] whitespace-nowrap"
          >
            New upload
          </button>
        </div>
      </div>

      {/* Navigation tabs */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-zinc-200 dark:border-zinc-800">
        {([
          { id: 'overview', label: 'Overview' },
          { id: 'content', label: 'Content' },
          { id: 'analytics', label: 'Analytics' },
          { id: 'monetization', label: 'Monetization' },
          { id: 'earnings', label: 'Earnings & Payouts' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'border-[#E11D48] text-[#111318] dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total views', value: formatCount(totalViews) },
          { label: 'Watch hours', value: watchHours.toFixed(1) },
          { label: 'Uploaded items', value: String(myVideos.length) },
          { label: 'Recorded earnings', value: formatCurrency(pendingEarnings + approvedEarnings + paidEarnings) },
        ].map((kpi) => (
          <div key={kpi.label} className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{kpi.label}</p>
            <p className="text-2xl font-semibold font-mono tabular-nums mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {(tab === 'overview' || tab === 'analytics') && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold font-display">Channel performance</h2>
            <div className="inline-flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs">
              {(['7d', '28d', '90d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-3 py-1 rounded-md ${range === r ? 'bg-white dark:bg-[#12141A] font-semibold' : 'text-zinc-500'}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Views trajectory ({range})</h3>
                <span className="text-xs font-mono text-zinc-500 tabular-nums">RPM {formatCurrency(rpm)} · Avg CPM {formatCurrency(avgCpm)}</span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,125,140,0.2)" />
                    <XAxis dataKey="day" stroke="#71717A" fontSize={12} />
                    <YAxis stroke="#71717A" fontSize={12} />
                    <Tooltip />
                    <Area type="monotone" dataKey="views" stroke="#E11D48" fill="#E11D48" fillOpacity={0.18} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold">Traffic sources (%)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trafficData} layout="vertical">
                    <XAxis type="number" hide />
                    <YAxis dataKey="source" type="category" width={92} stroke="#71717A" fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="share" fill="#E11D48" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {(tab === 'overview' || tab === 'content') && (
        <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Your videos & Shorts</h2>
            <span className="text-xs text-zinc-500 tabular-nums">{myVideos.length} items</span>
          </div>
          {myVideos.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-zinc-500">You haven&apos;t uploaded any videos yet.</p>
              <button type="button" onClick={onOpenUpload} className="px-4 py-2 rounded-lg bg-[#E11D48] text-white text-xs font-medium">
                Upload first video
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Title</th>
                    <th className="text-left px-4 py-2.5 font-medium">Type</th>
                    <th className="text-left px-4 py-2.5 font-medium">Visibility</th>
                    <th className="text-right px-4 py-2.5 font-medium">Views</th>
                    <th className="text-right px-4 py-2.5 font-medium">Likes</th>
                    <th className="text-right px-4 py-2.5 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {myVideos.map((v) => (
                    <tr key={v.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3 font-medium max-w-[300px] truncate">{v.title}</td>
                      <td className="px-4 py-3 text-xs text-zinc-500 capitalize">{v.kind}</td>
                      <td className="px-4 py-3 text-xs capitalize">{v.visibility}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatCount(v.views)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{formatCount(v.likes)}</td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button type="button" onClick={() => handleVisibilityToggle(v)} className="text-xs text-zinc-500 hover:text-[#E11D48] inline-flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" /> Toggle
                        </button>
                        <button type="button" onClick={() => handleDelete(v)} className="text-xs text-zinc-500 hover:text-rose-500 inline-flex items-center gap-1">
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'monetization' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-5">
            <div>
              <h2 className="text-lg font-semibold font-display">Partner Program eligibility</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Revenue sharing: {settings.creatorWatchSharePct}% watch-page ads · {settings.creatorShortsSharePct}% Shorts feed ads.
              </p>
            </div>
            <div className="space-y-4">
              {[
                { label: 'Subscribers', value: currentUser.subscriberCount, target: settings.minSubscribers },
                { label: 'Public watch hours', value: Math.round(watchHours), target: settings.minWatchHours },
                { label: 'Shorts views', value: shortsViews, target: settings.minShortsViews },
              ].map((m) => {
                const pct = Math.min(100, Math.round((m.value / Math.max(1, m.target)) * 100));
                return (
                  <div key={m.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{m.label}</span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        {formatCount(m.value)} / {formatCount(m.target)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div className="h-full bg-[#E11D48] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 text-xs flex items-center gap-2 text-zinc-500">
              {currentUser.monetizationStatus === 'approved' ? (
                <><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Approved for monetization</>
              ) : currentUser.monetizationStatus === 'pending' ? (
                <><Clock className="w-4 h-4 text-amber-500" /> Application under admin review</>
              ) : (
                <><AlertCircle className="w-4 h-4 text-zinc-400" /> Submit an application below when ready</>
              )}
            </div>
          </div>

          <form onSubmit={handleApplyMonetization} className="lg:col-span-5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold font-display">Apply for monetization</h3>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-500">Payout method</label>
              <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value as 'upi' | 'bank' | 'paypal' | 'stripe')} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
                <option value="upi">UPI</option>
                <option value="bank">Bank transfer</option>
                <option value="paypal">PayPal</option>
                <option value="stripe">Stripe Connect</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-500">Verified payout reference (UPI ID / email / IBAN)</label>
              <input value={payoutDetails} onChange={(e) => setPayoutDetails(e.target.value)} placeholder="creator@upi or payout account" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]">
              Submit application
            </button>
            {apps.length > 0 && (
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <p className="text-xs font-medium text-zinc-500">Previous applications</p>
                {apps.map((a) => (
                  <div key={a.id} className="text-xs flex justify-between">
                    <span className="capitalize">{a.payoutMethod} · {formatRelativeTime(a.createdAt)}</span>
                    <span className="capitalize font-medium">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {tab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
              <p className="text-xs text-zinc-500">Pending clearance</p>
              <p className="text-xl font-mono font-semibold tabular-nums mt-1">{formatCurrency(pendingEarnings)}</p>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
              <p className="text-xs text-zinc-500">Withdrawable balance</p>
              <p className="text-xl font-mono font-semibold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">{formatCurrency(withdrawable)}</p>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-4">
              <p className="text-xs text-zinc-500">Paid lifetime</p>
              <p className="text-xl font-mono font-semibold tabular-nums mt-1">{formatCurrency(paidEarnings)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-semibold">Auditable earnings ledger</h3>
              </div>
              {ledger.length === 0 ? (
                <p className="p-8 text-center text-sm text-zinc-500">No earnings entries recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="text-left px-4 py-2">Source</th>
                        <th className="text-left px-4 py-2">Description</th>
                        <th className="text-right px-4 py-2">Gross</th>
                        <th className="text-right px-4 py-2">Share</th>
                        <th className="text-right px-4 py-2">Net</th>
                        <th className="text-right px-4 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {ledger.map((e) => (
                        <tr key={e.id}>
                          <td className="px-4 py-2.5 capitalize">{e.source.replace('_', ' ')}</td>
                          <td className="px-4 py-2.5 max-w-[220px] truncate">{e.description}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatCurrency(e.grossAmount)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{100 - e.platformSharePct}%</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">{formatCurrency(e.creatorAmount)}</td>
                          <td className="px-4 py-2.5 text-right capitalize">{e.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <form onSubmit={handleWithdraw} className="lg:col-span-4 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12141A] rounded-xl p-5 space-y-3 h-fit">
              <h3 className="text-sm font-semibold">Request withdrawal</h3>
              <p className="text-xs text-zinc-500">Minimum threshold: {formatCurrency(settings.minWithdrawalAmount)}</p>
              <input type="number" min={1} step="0.01" value={withdrawAmt} onChange={(e) => setWithdrawAmt(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm font-mono tabular-nums" />
              <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value as 'upi' | 'bank' | 'paypal' | 'stripe')} className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm">
                <option value="upi">UPI</option>
                <option value="bank">Bank transfer</option>
                <option value="paypal">PayPal</option>
                <option value="stripe">Stripe</option>
              </select>
              <input value={withdrawRef} onChange={(e) => setWithdrawRef(e.target.value)} placeholder="Account or UPI ID" className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm" />
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#E11D48] text-white text-sm font-medium hover:bg-[#BE123C]">
                Request payout
              </button>
              {withdrawals.length > 0 && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs">
                  {withdrawals.map((w) => (
                    <div key={w.id} className="flex justify-between">
                      <span className="font-mono tabular-nums">{formatCurrency(w.amount)} · {w.method.toUpperCase()}</span>
                      <span className="capitalize">{w.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
