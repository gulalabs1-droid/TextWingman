'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users, DollarSign, TrendingUp, Zap, RefreshCw, Crown, Loader2,
  Activity, UserCheck, AlertTriangle, Download, ArrowRight, Bot, ChevronRight, ChevronDown, Radar,
} from 'lucide-react';
import {
  Sparkline, MiniDonut, AnimatedNumber, GrowthBadge,
  daySeriesFromMap, relTime, actionLabel, actionIcon,
} from './components/AdminCharts';
import { mockAdminOverview, mockFunnel, mockRevenueByDay, mockDailyBreakdown } from '@/lib/admin-demo-data';

const isDemoMode = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_ADMIN_DEMO_MODE === 'true';

type ActivityItem = { action: string; user_id: string | null; email: string | null; created_at: string };

type OverviewData = {
  totalUsers: number;
  signups: { h24: number; d7: number; d30: number };
  generations: { total: number; h24: number; d7: number; d30: number };
  activatedUsers: number;
  anonymous?: { people: number; people7d: number; activated: number };
  paidUsers: number;
  freeUsers: number;
  mrr: number;
  arr: number;
  projectedMrr: number;
  conversionRate: number;
  activationRate: number;
  planBreakdown: Record<string, number>;
  churn: { d7: number; d30: number };
  cancelingCount: number;
  genByDay: Record<string, number>;
  signupsByDay: Record<string, number>;
  signupGrowthPct: number;
  genGrowthPct: number;
  recentActivity: ActivityItem[];
  billing?: {
    verified: boolean;
    pricesVerified: boolean;
    checkedAt: string;
    stripeActiveSubs: number;
    appActiveSubs: number;
    staleAppRows: number | null;
    error: string | null;
  };
};

export default function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [secondsAgo, setSecondsAgo] = useState(0);
  const [expandedDay, setExpandedDay] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setSecondsAgo(0);
    if (isDemoMode) {
      setData(mockAdminOverview);
      setError('');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/overview');
      if (!res.ok) throw new Error('Failed to fetch');
      setData(await res.json());
      setError('');
    } catch {
      setError('Failed to load overview data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => {
    if (loading) return;
    const t = setInterval(() => setSecondsAgo(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [loading]);

  if (loading) return (
    <div className="flex items-center justify-center py-32">
      <Loader2 className="h-8 w-8 text-violet-500 animate-spin" />
    </div>
  );

  if (error || !data) return (
    <div className="text-center py-32 space-y-3">
      <p className="text-red-400 text-sm">{error || 'No data'}</p>
      <button onClick={fetchData} className="px-4 py-2 rounded-lg bg-white/[0.06] text-white/60 text-sm hover:bg-white/[0.10] transition">Retry</button>
    </div>
  );

  const genSpark = daySeriesFromMap(data.genByDay, 7);
  const signupSpark = daySeriesFromMap(data.signupsByDay, 7);
  const billingVerified = data.billing?.verified !== false && data.billing?.pricesVerified !== false;

  const kpis = [
    { label: 'Total Users', value: data.totalUsers, sub: `+${data.signups.h24} today`, icon: Users, color: 'text-blue-400', bg: 'bg-blue-500/10', spark: signupSpark, sparkColor: '#60a5fa', growthPct: data.signupGrowthPct },
    { label: 'Signups (7d)', value: data.signups.d7, sub: `${data.signups.h24} today`, icon: UserCheck, color: 'text-violet-400', bg: 'bg-violet-500/10', spark: signupSpark, sparkColor: '#8b5cf6', growthPct: data.signupGrowthPct },
    { label: 'AI Outputs (7d)', value: data.generations.d7, sub: `${data.generations.h24} today`, icon: Zap, color: 'text-fuchsia-400', bg: 'bg-fuchsia-500/10', spark: genSpark, sparkColor: '#c026d3', growthPct: data.genGrowthPct },
    { label: 'Activated', value: data.activatedUsers, sub: `${data.activationRate}% rate`, icon: Activity, color: 'text-orange-400', bg: 'bg-orange-500/10', spark: signupSpark, sparkColor: '#fb923c', growthPct: null },
    { label: 'Anonymous Visitors', value: data.anonymous?.people ?? 0, sub: `${data.anonymous?.activated ?? 0} used a product action`, icon: Bot, color: 'text-fuchsia-400', bg: 'bg-fuchsia-500/10', spark: signupSpark, sparkColor: '#c026d3', growthPct: null },
  ];

  const funnelStages = [
    { label: 'Registered Users', count: data.totalUsers, color: 'from-blue-500 to-blue-600', dot: 'bg-blue-500', href: '/admin/users' },
    { label: 'Activated (1+ action)', count: data.activatedUsers, color: 'from-violet-500 to-fuchsia-600', dot: 'bg-violet-500', href: '/admin/users' },
    { label: 'Paid', count: data.paidUsers, color: 'from-emerald-500 to-green-600', dot: 'bg-emerald-500', href: '/admin/billing' },
  ];

  const dotColors: Record<string, string> = { weekly: 'bg-violet-500', monthly: 'bg-blue-500', annual: 'bg-emerald-500' };
  const donutColors: Record<string, string> = { weekly: '#8b5cf6', monthly: '#3b82f6', annual: '#10b981' };

  // Demo funnel has 5 stages; live has 3
  const demoFunnelStages = isDemoMode
    ? mockFunnel.map((s, i) => ({
        label: s.label,
        count: s.count,
        color: ['from-blue-500 to-blue-600', 'from-violet-500 to-fuchsia-600', 'from-fuchsia-500 to-pink-600', 'from-amber-500 to-orange-600', 'from-emerald-500 to-green-600'][i],
        dot: ['bg-blue-500', 'bg-violet-500', 'bg-fuchsia-500', 'bg-amber-500', 'bg-emerald-500'][i],
        href: '/admin/users',
      }))
    : null;

  return (
    <div className="space-y-5">

      {/* ── 1. Smart Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white">Overview</h1>
            <GrowthBadge pct={data.signupGrowthPct} />
            <span className="text-white/20 text-xs">+{data.signups.d7} signups this week</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full ${billingVerified ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20' : 'text-amber-300 bg-amber-500/10 border border-amber-500/20'}`}>
              <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${billingVerified ? 'bg-emerald-400' : 'bg-amber-300'}`} />{billingVerified ? 'Telemetry connected' : 'Billing needs attention'}
            </span>
            <span className="text-white/20 text-xs">· Updated {secondsAgo}s ago</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- authenticated CSV download */}
          <a download href="/api/admin/export-users" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-white/40 text-xs hover:bg-white/[0.08] hover:text-white/70 transition">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <Link href="/admin/users" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-white/40 text-xs hover:bg-white/[0.08] hover:text-white/70 transition">
            <AlertTriangle className="h-3.5 w-3.5" /> Churned
          </Link>
          <button onClick={fetchData} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-400 text-xs font-medium hover:bg-violet-500/20 transition">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* ── 2. KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="relative overflow-hidden rounded-2xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.05] hover:border-white/[0.12] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/20 transition-all duration-200 p-4">
            <div className="flex items-start justify-between mb-1">
              <div>
                <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">{k.label}</p>
                <AnimatedNumber value={k.value} className="text-2xl font-bold text-white mt-0.5" />
              </div>
              <div className={`p-1.5 rounded-lg ${k.bg} shrink-0`}>
                <k.icon className={`h-3.5 w-3.5 ${k.color}`} />
              </div>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] text-white/30">{k.sub}</span>
              {k.growthPct !== null && <GrowthBadge pct={k.growthPct!} />}
            </div>
            <div className="-mx-1"><Sparkline values={k.spark} color={k.sparkColor} h={30} /></div>
          </div>
        ))}
      </div>

      {/* ── 3. Revenue + Plan Health ── */}
      {data.billing && (!data.billing.verified || !data.billing.pricesVerified || (data.billing.staleAppRows ?? 0) > 0) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <p className="font-bold">Revenue needs reconciliation</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-100/70">
              {!data.billing.verified
                ? 'Stripe could not be checked, so revenue is intentionally not treated as verified.'
                : !data.billing.pricesVerified
                  ? 'At least one configured Stripe price is missing, inactive, or does not match the app price. Check Billing before interpreting MRR.'
                  : `${data.billing.staleAppRows} app subscription row(s) are not active in Stripe. The overview uses Stripe-verified paid users and MRR.`}
            </p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.05] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/20 transition-all duration-200 p-5">
          <div className="flex items-start justify-between mb-1">
            <div>
              <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">Monthly Recurring Revenue</p>
              <div className="flex items-end gap-2 mt-1">
                {billingVerified
                  ? <AnimatedNumber value={data.mrr} prefix="$" decimals={2} className="text-3xl font-bold text-white" />
                  : <span className="text-3xl font-bold text-white">--</span>}
                <span className="text-white/25 text-sm mb-0.5">/ mo</span>
              </div>
            </div>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 shrink-0"><DollarSign className="h-3.5 w-3.5 text-emerald-400" /></div>
          </div>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[11px] text-white/25">{billingVerified ? `$${data.arr} ARR` : 'Stripe unverified'}</span>
            <span className="text-white/10">·</span>
            {billingVerified && data.projectedMrr > data.mrr
              ? <span className="text-[11px] text-emerald-400/60 font-medium">Projected next month: ${data.projectedMrr}</span>
              : <span className="text-[11px] text-white/20">{billingVerified ? 'Flat growth projected' : 'Awaiting Stripe check'}</span>
            }
          </div>
          {!billingVerified || data.paidUsers === 0
            ? <div className="h-8 rounded-lg border border-dashed border-white/[0.06] flex items-center justify-center"><span className="text-[11px] text-white/15">{billingVerified ? 'First paid user coming soon' : 'Revenue verification pending'}</span></div>
            : <Sparkline values={isDemoMode ? daySeriesFromMap(mockRevenueByDay, 7) : Array(7).fill(data.mrr)} color="#10b981" h={34} />
          }
          <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-white/[0.05] text-center">
            {[['Paid', billingVerified ? data.paidUsers : '--', ''], ['Conv.', billingVerified ? `${data.conversionRate}%` : '--', ''], ['Churn 7d', data.churn.d7, data.churn.d7 > 0 ? 'text-red-400' : ''], ['Canceling', data.cancelingCount, data.cancelingCount > 0 ? 'text-amber-400' : '']].map(([l, v, cls]) => (
              <div key={String(l)}>
                <p className="text-[10px] text-white/20 uppercase">{l}</p>
                <p className={`text-sm font-bold text-white ${cls}`}>{v}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] hover:bg-white/[0.05] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/20 transition-all duration-200 p-5">
          <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider mb-4">Plan Breakdown</p>
          {data.totalUsers === 0
            ? <div className="flex items-center justify-center h-24"><span className="text-white/15 text-sm">No users yet</span></div>
            : <div className="flex items-center gap-5">
                <MiniDonut segments={[
                  { value: data.freeUsers, color: 'rgba(139,92,246,0.4)' },
                  ...Object.entries(data.planBreakdown).map(([plan, count]) => ({ value: count, color: donutColors[plan] || '#f59e0b' })),
                ]} />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-violet-500/40" /><span className="text-xs text-white/50">Free</span></div>
                    <div className="text-right"><span className="text-sm font-bold text-white">{data.freeUsers}</span><span className="text-[10px] text-white/25 ml-1">{data.totalUsers > 0 ? Math.round((data.freeUsers / data.totalUsers) * 100) : 0}%</span></div>
                  </div>
                  {Object.entries(data.planBreakdown).map(([plan, count]) => (
                    <div key={plan} className="flex items-center justify-between">
                      <div className="flex items-center gap-2"><div className={`w-2 h-2 rounded-full ${dotColors[plan] || 'bg-amber-500'}`} /><span className="text-xs text-white/50 capitalize">{plan}</span></div>
                      <div className="text-right"><span className="text-sm font-bold text-white">{count}</span><span className="text-[10px] text-white/25 ml-1">{data.totalUsers > 0 ? Math.round((count / data.totalUsers) * 100) : 0}%</span></div>
                    </div>
                  ))}
                  {Object.keys(data.planBreakdown).length === 0 && <p className="text-xs text-white/15 italic">No paid plans yet</p>}
                </div>
              </div>
          }
        </div>
      </div>

      {/* ── 3b. Daily P&L Breakdown (Demo) ── */}
      {isDemoMode && (() => {
        const rows = mockDailyBreakdown();
        const sum = (fn: (r: typeof rows[0]) => number) => rows.reduce((s, r) => s + fn(r), 0);
        const totRev = sum(r => r.revenue);
        const totCost = Math.round(sum(r => r.totalCost) * 100) / 100;
        const totProfit = Math.round(sum(r => r.netProfit) * 100) / 100;
        const avgMargin = Math.round((totProfit / totRev) * 1000) / 10;
        return (
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">Daily P&L Breakdown (7d)</p>
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-emerald-400/60 font-medium">Week Total: ${totRev.toLocaleString()}</span>
                <span className="text-white/10">·</span>
                <span className="text-[10px] text-emerald-400/60 font-medium">Profit: ${totProfit.toLocaleString()}</span>
                <span className="text-white/10">·</span>
                <span className="text-[10px] text-emerald-400/60 font-medium">Margin: {avgMargin}%</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs whitespace-nowrap">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="text-left py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Day</th>
                    <th className="text-left py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Date</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Revenue</th>
                    <th className="text-right py-2 pr-3 text-white/20 font-medium uppercase tracking-wider text-[9px]">Wkly</th>
                    <th className="text-right py-2 pr-3 text-white/20 font-medium uppercase tracking-wider text-[9px]">Mthly</th>
                    <th className="text-right py-2 pr-3 text-white/20 font-medium uppercase tracking-wider text-[9px]">Annual</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Costs</th>
                    <th className="text-right py-2 pr-3 text-emerald-400/40 font-bold uppercase tracking-wider">Profit</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Margin</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Signups</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Gens</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Activated</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">+Paid</th>
                    <th className="text-right py-2 pr-3 text-white/30 font-semibold uppercase tracking-wider">Churn</th>
                    <th className="text-right py-2 text-white/30 font-semibold uppercase tracking-wider">Active</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const isOpen = expandedDay === r.date;
                    const today = r.isToday;
                    return (
                    <React.Fragment key={r.date}>
                    <tr
                      className={`border-b border-white/[0.04] hover:bg-white/[0.05] transition cursor-pointer select-none ${today ? 'bg-violet-500/[0.06] border-l-2 border-l-violet-500' : ''} ${isOpen ? 'bg-white/[0.05]' : ''}`}
                      onClick={() => setExpandedDay(isOpen ? null : r.date)}
                    >
                      <td className="py-2.5 pr-3 text-white/60 font-medium">
                        <span className="flex items-center gap-1.5">
                          <ChevronDown className={`h-3 w-3 text-white/30 transition-transform ${isOpen ? 'rotate-0' : '-rotate-90'}`} />
                          {r.day}
                          {today && <span className="text-[8px] bg-violet-500/30 text-violet-300 font-bold px-1.5 py-0.5 rounded-full ml-1">LIVE</span>}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-white/40">{r.date}</td>
                      <td className="py-2.5 pr-3 text-right font-bold text-emerald-400">
                        ${r.revenue.toLocaleString()}
                        {today && r.projectedRevenue && <span className="text-[9px] text-white/25 ml-1">→ ${r.projectedRevenue.toLocaleString()}</span>}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-violet-400/60">${r.weeklyRev}</td>
                      <td className="py-2.5 pr-3 text-right text-blue-400/60">${r.monthlyRev}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-400/60">${r.annualRev}</td>
                      <td className="py-2.5 pr-3 text-right text-red-400/70">${r.totalCost}</td>
                      <td className="py-2.5 pr-3 text-right font-bold text-emerald-300">${r.netProfit.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right text-white/50">{r.margin}%</td>
                      <td className="py-2.5 pr-3 text-right font-bold text-blue-400">{r.signups}</td>
                      <td className="py-2.5 pr-3 text-right font-bold text-fuchsia-400">{r.generations.toLocaleString()}</td>
                      <td className="py-2.5 pr-3 text-right text-orange-400">{r.activations}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-400 font-medium">+{r.newPaid}</td>
                      <td className="py-2.5 pr-3 text-right text-red-400 font-medium">-{r.churned}</td>
                      <td className="py-2.5 text-right text-white/70 font-bold">{r.activePaid}</td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={15} className="p-0">
                          <div className="px-5 py-5 bg-gradient-to-b from-white/[0.04] to-white/[0.01] border-b border-white/[0.08]">
                            {today && r.dayProgress != null && (
                              <div className="mb-4 p-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[10px] text-violet-300 font-bold uppercase">Day Progress</span>
                                  <span className="text-xs text-violet-300 font-bold">{r.dayProgress}% complete</span>
                                </div>
                                <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                                  <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 rounded-full transition-all" style={{ width: `${r.dayProgress}%` }} />
                                </div>
                                <div className="flex items-center justify-between mt-2">
                                  <span className="text-[10px] text-white/30">Earned so far: <strong className="text-emerald-400">${r.revenue.toLocaleString()}</strong></span>
                                  <span className="text-[10px] text-white/30">Projected EOD: <strong className="text-emerald-300">${(r.projectedRevenue || 0).toLocaleString()}</strong></span>
                                </div>
                              </div>
                            )}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                              {[
                                { label: today ? 'Revenue So Far' : 'Gross Revenue', value: `$${r.revenue.toLocaleString()}`, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
                                { label: 'Net Profit', value: `$${r.netProfit.toLocaleString()}`, color: r.netProfit >= 0 ? 'text-emerald-300' : 'text-red-400', bg: r.netProfit >= 0 ? 'bg-emerald-500/10' : 'bg-red-500/10', border: r.netProfit >= 0 ? 'border-emerald-500/20' : 'border-red-500/20' },
                                { label: 'Profit Margin', value: `${r.margin}%`, color: 'text-white', bg: 'bg-white/[0.06]', border: 'border-white/[0.08]' },
                                { label: 'Net Sub Change', value: `${r.newPaid - r.churned >= 0 ? '+' : ''}${r.newPaid - r.churned}`, color: r.newPaid - r.churned >= 0 ? 'text-emerald-400' : 'text-red-400', bg: r.newPaid - r.churned >= 0 ? 'bg-emerald-500/10' : 'bg-red-500/10', border: r.newPaid - r.churned >= 0 ? 'border-emerald-500/20' : 'border-red-500/20' },
                              ].map(c => (
                                <div key={c.label} className={`p-3 rounded-xl ${c.bg} border ${c.border} text-center`}>
                                  <p className="text-[10px] text-white/40 uppercase font-semibold mb-1">{c.label}</p>
                                  <p className={`text-xl font-bold ${c.color}`}>{c.value}</p>
                                </div>
                              ))}
                            </div>
                            <p className="text-[10px] text-white/25 uppercase font-semibold mb-2 tracking-wider">Revenue by Plan</p>
                            <div className="grid grid-cols-3 gap-3 mb-4">
                              {[
                                { label: 'Weekly', value: r.weeklyRev, color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/15' },
                                { label: 'Monthly', value: r.monthlyRev, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/15' },
                                { label: 'Annual', value: r.annualRev, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/15' },
                              ].map(c => (
                                <div key={c.label} className={`p-3 rounded-xl ${c.bg} border ${c.border} text-center`}>
                                  <p className="text-[10px] text-white/30 uppercase mb-1">{c.label}</p>
                                  <p className={`text-sm font-bold ${c.color}`}>${c.value}</p>
                                  <div className="mt-1.5 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full ${c.label === 'Weekly' ? 'bg-violet-500' : c.label === 'Monthly' ? 'bg-blue-500' : 'bg-emerald-500'}`} style={{ width: `${r.revenue > 0 ? Math.round((c.value / r.revenue) * 100) : 0}%` }} />
                                  </div>
                                  <p className="text-[9px] text-white/20 mt-1">{r.revenue > 0 ? Math.round((c.value / r.revenue) * 100) : 0}%</p>
                                </div>
                              ))}
                            </div>
                            <p className="text-[10px] text-white/25 uppercase font-semibold mb-2 tracking-wider">Costs & Efficiency</p>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/15 text-center">
                                <p className="text-[10px] text-white/30 uppercase mb-1">API Cost</p>
                                <p className="text-sm font-bold text-red-400">${r.apiCost}</p>
                                <p className="text-[9px] text-white/20">{r.generations > 0 ? `$${(r.apiCost / r.generations * 1000).toFixed(2)}/1k` : '-'}</p>
                              </div>
                              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/15 text-center">
                                <p className="text-[10px] text-white/30 uppercase mb-1">Infra Cost</p>
                                <p className="text-sm font-bold text-red-400">${r.infraCost}</p>
                                <p className="text-[9px] text-white/20">fixed/day</p>
                              </div>
                              <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/15 text-center">
                                <p className="text-[10px] text-white/30 uppercase mb-1">Activation Rate</p>
                                <p className="text-sm font-bold text-orange-400">{r.signups > 0 ? Math.round((r.activations / r.signups) * 100) : 0}%</p>
                                <p className="text-[9px] text-white/20">{r.activations} of {r.signups}</p>
                              </div>
                              <div className="p-3 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/15 text-center">
                                <p className="text-[10px] text-white/30 uppercase mb-1">Gens / Signup</p>
                                <p className="text-sm font-bold text-fuchsia-400">{r.signups > 0 ? (r.generations / r.signups).toFixed(1) : '-'}</p>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/[0.08]">
                    <td colSpan={2} className="py-2.5 text-white/50 font-bold">Total</td>
                    <td className="py-2.5 pr-3 text-right font-bold text-emerald-300">${totRev.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-violet-300">${sum(r => r.weeklyRev).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-blue-300">${sum(r => r.monthlyRev).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-emerald-300">${sum(r => r.annualRev).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-red-300">${totCost.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right font-bold text-emerald-200">${totProfit.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-white/50">{avgMargin}%</td>
                    <td className="py-2.5 pr-3 text-right font-bold text-blue-300">{sum(r => r.signups).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right font-bold text-fuchsia-300">{sum(r => r.generations).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right text-orange-300">{sum(r => r.activations)}</td>
                    <td className="py-2.5 pr-3 text-right text-emerald-300">+{sum(r => r.newPaid)}</td>
                    <td className="py-2.5 pr-3 text-right text-red-300">-{sum(r => r.churned)}</td>
                    <td className="py-2.5 text-right text-white/70 font-bold">{rows[rows.length - 1].activePaid}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ── 4. Growth Funnel ── */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5">
        <div className="flex items-center justify-between mb-5">
          <div>
            <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">Growth Funnel</p>
            <p className="text-white/20 text-xs mt-0.5">Tap a stage to view users</p>
          </div>
          <TrendingUp className="h-4 w-4 text-violet-400/50" />
        </div>
        <div className="flex items-stretch gap-0">
          {(demoFunnelStages || funnelStages).map((stage, i, arr) => {
            const max = arr[0].count || 1;
            const pct = Math.round((stage.count / max) * 100);
            const dropPct = i > 0 && arr[i - 1].count > 0 ? Math.round(((arr[i - 1].count - stage.count) / arr[i - 1].count) * 100) : null;
            return (
              <div key={stage.label} className="flex items-center flex-1 min-w-0">
                {i > 0 && (
                  <div className="flex flex-col items-center px-1.5 shrink-0">
                    <ChevronRight className="h-3.5 w-3.5 text-white/15" />
                    {dropPct !== null && <span className={`text-[9px] font-bold mt-0.5 ${dropPct > 50 ? 'text-red-400' : dropPct > 20 ? 'text-amber-400' : 'text-emerald-400'}`}>-{dropPct}%</span>}
                  </div>
                )}
                <Link href={stage.href} className="flex-1 min-w-0 p-3 rounded-xl bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.07] hover:border-white/[0.12] transition-all group">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <div className={`w-1.5 h-1.5 rounded-full ${stage.dot}`} />
                    <span className="text-[10px] font-semibold text-white/35 uppercase tracking-wide truncate">{stage.label}</span>
                  </div>
                  <p className="text-xl font-bold text-white">{stage.count.toLocaleString()}</p>
                  <div className="mt-2 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                    <div className={`h-full bg-gradient-to-r ${stage.color} rounded-full`} style={{ width: `${Math.max(pct, 4)}%` }} />
                  </div>
                  <p className="text-[10px] text-white/20 mt-1">{pct}% of total</p>
                  <p className="text-[10px] text-violet-400/40 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity">See users →</p>
                </Link>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/[0.05] text-center">
          {[['Activation', `${data.activationRate}%`], ['Free → Paid', `${data.activatedUsers > 0 ? Math.round((data.paidUsers / data.activatedUsers) * 100) : 0}%`], ['Overall Conv.', `${data.conversionRate}%`]].map(([l, v]) => (
            <div key={l}><p className="text-[10px] text-white/20 uppercase">{l}</p><p className="text-base font-bold text-white">{v}</p></div>
          ))}
        </div>
      </div>

      {/* ── 5. Activity Feed + Quick Actions ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">Latest Product Activity (30 days)</p>
            <span className="text-[10px] text-white/20 bg-white/[0.03] px-2 py-0.5 rounded-full border border-white/[0.06]">{data.recentActivity.length} events</span>
          </div>
          {data.recentActivity.length === 0
            ? <div className="py-8 text-center">
                <div className="w-10 h-10 rounded-full bg-white/[0.03] border border-dashed border-white/[0.07] flex items-center justify-center mx-auto mb-3">
                  <Activity className="h-4 w-4 text-white/10" />
                </div>
                <p className="text-white/20 text-sm">Quiet so far — first activity will appear here</p>
              </div>
            : <div className="space-y-0.5">
                {data.recentActivity.slice(0, 12).map((ev, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/[0.04] transition group cursor-pointer">
                    <span className="text-sm shrink-0">{actionIcon(ev.action)}</span>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs text-white/60 font-medium">{ev.email ? ev.email.split('@')[0] : 'anon'}</span>
                      <span className="text-xs text-white/25 ml-1">{actionLabel(ev.action)}</span>
                    </div>
                    <span className="text-[10px] text-white/15 shrink-0 group-hover:text-white/35 transition">{relTime(ev.created_at)}</span>
                  </div>
                ))}
              </div>
          }
        </div>
        <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5">
          <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider mb-4">Quick Actions</p>
          <div className="space-y-2">
            {[
              { icon: Download, label: 'Export users (CSV)', href: '/api/admin/export-users', color: 'text-blue-400' },
              { icon: Users, label: 'All users', href: '/admin/users', color: 'text-violet-400' },
              { icon: Crown, label: 'Paid users', href: '/admin/billing', color: 'text-amber-400' },
              { icon: AlertTriangle, label: 'Churn report', href: '/admin/billing', color: 'text-red-400' },
              { icon: TrendingUp, label: 'Full funnel', href: '/admin/funnel', color: 'text-emerald-400' },
              { icon: Radar, label: 'Growth command center', href: '/admin/growth', color: 'text-fuchsia-400' },
              { icon: DollarSign, label: 'Billing details', href: '/admin/billing', color: 'text-fuchsia-400' },
            ].map((a) => (
              <Link key={a.label} href={a.href} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:bg-white/[0.07] hover:border-white/[0.12] transition-all group">
                <a.icon className={`h-3.5 w-3.5 ${a.color} shrink-0`} />
                <span className="text-xs font-medium text-white/50 group-hover:text-white/80 transition flex-1">{a.label}</span>
                <ArrowRight className="h-3 w-3 text-white/10 group-hover:text-white/35 group-hover:translate-x-0.5 transition-all" />
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* ── 6. AI Performance ── */}
      <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5">
        <div className="flex items-center gap-2 mb-4">
          <Bot className="h-4 w-4 text-violet-400/60" />
          <p className="text-[11px] font-semibold text-white/35 uppercase tracking-wider">Coach Intelligence</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          {[
            { label: 'All-Time AI Outputs', value: data.generations.total.toLocaleString() },
            { label: 'Avg / User', value: data.totalUsers > 0 ? (data.generations.total / data.totalUsers).toFixed(1) : '0' },
            { label: 'Today', value: data.generations.h24.toString() },
            { label: 'Last 30d', value: data.generations.d30.toString() },
          ].map(s => (
            <div key={s.label} className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.05] text-center">
              <p className="text-[10px] text-white/25 uppercase mb-1">{s.label}</p>
              <p className="text-lg font-bold text-white">{s.value}</p>
            </div>
          ))}
        </div>
        <div className="flex items-start gap-3 p-3 rounded-xl bg-violet-500/[0.05] border border-violet-500/10">
          <span className="text-base shrink-0">💡</span>
          <p className="text-xs text-white/40 leading-relaxed">
            {data.activationRate < 40
              ? `Activation is ${data.activationRate}%. Observe real visitors trying paste, generate and copy. Test one change at a time; there is not enough evidence here to claim screenshot uploads improve conversion.`
              : data.conversionRate < 10
              ? `Conversion is ${data.conversionRate}%. Check whether activated users return and reach checkout before changing prices or adding a paywall.`
              : `Strong ${data.conversionRate}% conversion. Your next lever is reducing churn — ${data.churn.d30} cancelations in the last 30 days.`
            }
          </p>
        </div>
      </div>
    </div>
  );
}
