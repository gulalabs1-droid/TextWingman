'use client';

import { useState } from 'react';
import type { passSales } from '@/lib/pass-sales';

export function PassSales() {
  type Report = ReturnType<typeof passSales>;
  const [report, setReport] = useState<Report & {legacy: Report}>();
  const [state, setState] = useState('idle');
  async function load() {
    setState('loading');
    setReport(undefined);
    try {
      const res = await fetch('/api/admin/pass-sales', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      setReport(await res.json());
      setState('ready');
    } catch { setState('error'); }
  }
  return <section className="rounded-2xl border border-brand/25 bg-brand/5 p-5 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-bold">$4.99 7-Day Pass · Last 14 days</h2>
      <button className="rounded-xl bg-brand px-4 py-3 font-bold text-brand-ink" disabled={state === 'loading'} onClick={load}>
        {state === 'loading' ? 'Checking Stripe…' : 'Check Stripe sales'}
      </button>
    </div>
    <p className="mt-2 text-xs text-white/70">By checkout creation date, before fees. One-time payments do not contribute to MRR.</p>
    {state === 'error' && <p role="alert">Stripe could not verify the full report. Sales unknown.</p>}
    {report && <div aria-live="polite" className="mt-4">
      <p className="text-lg font-bold text-brand">{report.starts} checkouts · {report.sales} sales · {report.buyers} unique buyers · ${(report.cents / 100).toFixed(2)}</p>
      <p className="mt-2">{!report.starts ? 'No pass checkouts yet. Test the path from a free reply to the plan picker.' : !report.sales ? 'Check payment status and open sessions before changing price.' : 'Compare paid sales by source before scaling any campaign.'}</p>
      <p className="text-xs text-white/70">Refunded, disputed or unmatched payments excluded: {report.excluded}</p>
      {report.legacy.starts > 0 && <p>Separate $3.99 Weekend Pass: {report.legacy.starts} checkouts · {report.legacy.sales} sales · ${(report.legacy.cents / 100).toFixed(2)}</p>}
      {report.sources.map(row => <div key={row.label} className="flex flex-wrap justify-between gap-2 border-t border-white/10 py-2">
        <span className="break-all">{row.label}</span><span>{row.starts} checkouts · {row.sales} sales</span>
      </div>)}
    </div>}
  </section>;
}
