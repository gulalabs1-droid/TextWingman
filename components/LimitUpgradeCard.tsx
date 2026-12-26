'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { track } from '@/lib/analytics';
import { PLAN_PRICES, FIRST_MONTH_PROMO_CODE, FIRST_MONTH_PRICE_DISPLAY } from '@/lib/pricing';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import { isPass7Available } from '@/lib/stripe';

export type LimitUpgradeCardProps = {
  nextFreeAt: Date | null;
  source: string;
};

function formatTimeUntil(date: Date | null): string | null {
  if (!date) return null;
  const ms = date.getTime() - Date.now();
  if (ms <= 0) return null;
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const minutes = Math.ceil((ms % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function buildUtmParams(source: string): URLSearchParams {
  const params = new URLSearchParams({ src: source });
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'video_id'].forEach(k => {
      const v = url.searchParams.get(k);
      if (v) params.set(k, v);
    });
  }
  return params;
}

export function LimitUpgradeCard({ nextFreeAt, source }: LimitUpgradeCardProps) {
  const pass7Available = isPass7Available();
  const timeUntil = formatTimeUntil(nextFreeAt);
  
  useEffect(() => {
    track('paywall_viewed', { source, from: 'limit_card' });
  }, [source]);

  const utmParams = buildUtmParams(source);

  const pass7Url = new URL('/pricing', 'https://textwingman.app');
  pass7Url.searchParams.set('plan', 'pass7');
  pass7Url.searchParams.set('start', '1');
  pass7Url.searchParams.set('from', 'limit');
  utmParams.forEach((v, k) => pass7Url.searchParams.set(k, v));

  const monthlyUrl = new URL('/pricing', 'https://textwingman.app');
  monthlyUrl.searchParams.set('plan', 'monthly');
  monthlyUrl.searchParams.set('promo', FIRST_MONTH_PROMO_CODE);
  monthlyUrl.searchParams.set('start', '1');
  monthlyUrl.searchParams.set('from', 'limit');
  utmParams.forEach((v, k) => monthlyUrl.searchParams.set(k, v));

  const handlePass7Click = () => {
    track('upgrade_clicked', { source, from: 'limit_card', plan: 'pass7' });
  };

  const handleMonthlyClick = () => {
    track('upgrade_clicked', { source, from: 'limit_card', plan: 'monthly' });
  };

  return (
    <section
      aria-labelledby="limit-upgrade-title"
      className="rounded-2xl border border-brand/30 bg-brand/[0.08] p-4"
    >
      <h2 id="limit-upgrade-title" className="text-sm font-bold text-white">
        You&apos;ve used today&apos;s {FREE_REPLY_LIMIT} free tries.
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-white/60">
        Your next free try unlocks {timeUntil ? `in ${timeUntil}` : 'within 24 hours'}. Or keep going now:
      </p>

      <div className="mt-4 flex flex-col gap-2.5">
        {pass7Available && (
          <Link
            href={`${pass7Url.pathname}${pass7Url.search}`}
            onClick={handlePass7Click}
            className="flex min-h-12 flex-col items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-center font-bold text-brand-ink transition-colors hover:bg-brand-soft"
          >
            <span className="text-sm">Unlimited for 7 days &middot; {PLAN_PRICES.pass7.displayAmount}</span>
            <span className="text-[10px] font-semibold opacity-80">One-time. No subscription.</span>
          </Link>
        )}
        <Link
          href={`${monthlyUrl.pathname}${monthlyUrl.search}`}
          onClick={handleMonthlyClick}
          className="flex min-h-12 flex-col items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-center font-semibold text-white/90 transition-colors hover:bg-white/10"
        >
          <span className="text-sm">Pro monthly &middot; {FIRST_MONTH_PRICE_DISPLAY} first month</span>
          <span className="text-[10px] text-white/55">Then {PLAN_PRICES.monthly.displayAmount}/mo. Cancel anytime.</span>
        </Link>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-white/50">
        You still review and send every reply. We never touch your inbox.
      </p>
    </section>
  );
}
