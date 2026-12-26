import { Suspense } from 'react';
import Link from 'next/link';
import { Check, ArrowLeft, ArrowUpRight, CheckCircle2, Sparkles, Target, Shield, Send, Crown } from 'lucide-react';
import { ANNUAL_SAVINGS_DISPLAY, ANNUAL_SAVINGS_PERCENT, ANNUAL_MONTHLY_EQUIVALENT_DISPLAY, PLAN_PRICES, FIRST_MONTH_PROMO_CODE, FIRST_MONTH_PRICE_DISPLAY } from '@/lib/pricing';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import { isPass7Available } from '@/lib/stripe';
import { PricingClient } from './pricing-client';

export const dynamic = 'force-dynamic';

function PlanCards({ pass7Available }: { pass7Available: boolean }) {
  return (
    <>
      <h2 className="sr-only">Choose a plan</h2>
      
      {/* 7-day Pass - Featured */}
      {pass7Available && (
        <section className="mx-auto mb-5 flex w-full max-w-5xl flex-col gap-5 rounded-3xl border border-[#d0a7ff]/50 bg-[#20152f] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-2xl font-black text-white">7-Day Pass <span className="text-[#d0a7ff]">{PLAN_PRICES.pass7.displayAmount} once</span></h3>
            <p className="mt-2 text-sm text-white/80">Help you through this one conversation. 7 days of Pro, no subscription, no renewal.</p>
          </div>
          <Link
            href="/pricing?plan=pass7&start=1"
            className="shrink-0 rounded-xl bg-[#d0a7ff] px-6 py-4 text-center text-sm font-black text-[#200932] hover:bg-[#ebd6ff]"
          >
            Get 7 days for {PLAN_PRICES.pass7.displayAmount}
          </Link>
        </section>
      )}
      
      {/* Weekend Pass */}
      <section className="mx-auto mb-8 flex w-full max-w-5xl flex-col gap-5 rounded-3xl border border-[#524761] bg-[#20152f] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-black text-white">Weekend Pass <span className="text-[#d0a7ff]">$3.99 once</span></h3>
          <p className="mt-2 text-sm text-white/80">72 hours of Pro starting at payment. No renewal.</p>
        </div>
        <Link
          href="/pricing?plan=weekend&start=1"
          className="shrink-0 rounded-xl border border-[#927aa9] bg-[#2e2739] px-6 py-4 text-center text-sm font-black text-white hover:border-[#d0a7ff]"
        >
          Get 72 hours for $3.99
        </Link>
      </section>
      
      <div className="grid md:grid-cols-3 gap-5 w-full max-w-5xl mx-auto">
        {/* Monthly Plan — lower-commitment first choice */}
        <div className="relative flex flex-col bg-[#2e2739] border border-[#b78ae0] rounded-3xl p-7">
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#d0a7ff] px-4 py-1.5 text-[10px] font-black tracking-wider text-[#200932] whitespace-nowrap">LAUNCH: FIRST MONTH {FIRST_MONTH_PRICE_DISPLAY}</span>
          <div className="text-center mb-6 pt-2">
            <h3 className="text-xl font-black text-white mb-1">Pro Monthly</h3>
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-2xl font-black text-white/50 line-through">{PLAN_PRICES.monthly.displayAmount}</span>
              <span className="text-4xl font-black text-[#d0a7ff]">{FIRST_MONTH_PRICE_DISPLAY}</span>
              <span className="text-white/30 text-sm">first month</span>
            </div>
            <p className="text-white/40 text-xs mt-1.5">Then {PLAN_PRICES.monthly.displayAmount}/mo. Cancel anytime.</p>
          </div>
          <ul className="space-y-2.5 mb-7 flex-1">
            <li className="flex items-center gap-2.5 text-white/80 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Unlimited replies + Coach Mode
            </li>
            <li className="flex items-center gap-2.5 text-white/80 text-sm">
              <Target className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Get context and suggestions for your next move
            </li>
            <li className="flex items-center gap-2.5 text-white/80 text-sm">
              <Shield className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Review and edit every reply before sending
            </li>
            <li className="flex items-center gap-2.5 text-white/60 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Openers, message reads and follow-up ideas
            </li>
            <li className="flex items-center gap-2.5 text-white/60 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Cancel anytime
            </li>
          </ul>
          <Link
            href="/pricing?plan=monthly&start=1"
            className="w-full py-3.5 bg-[#d0a7ff] text-[#200932] font-black text-sm rounded-xl hover:bg-[#ebd6ff] transition-colors text-center block"
          >
            Get first month for {FIRST_MONTH_PRICE_DISPLAY} →
          </Link>
        </div>

        <div className="relative flex flex-col rounded-3xl border border-[#524761] bg-[#271c3a] p-7">
          <div className="text-center mb-6 pt-2">
            <h3 className="text-xl font-black text-white mb-1">Free</h3>
            <div className="flex items-baseline justify-center gap-1"><span className="text-4xl font-black text-white">$0</span><span className="text-white/40 text-sm"> to start</span></div>
            <p className="text-white/45 text-xs mt-1.5">No card required.</p>
          </div>
          <ul className="space-y-2.5 mb-7 flex-1">
            <li className="flex items-start gap-2.5 text-white/80 text-sm"><Check className="mt-0.5 h-4 w-4 text-[#d0a7ff] flex-shrink-0" /> {FREE_REPLY_LIMIT} free replies a day</li>
            <li className="flex items-start gap-2.5 text-white/80 text-sm"><Check className="mt-0.5 h-4 w-4 text-[#d0a7ff] flex-shrink-0" /> Edit and copy your reply</li>
            <li className="flex items-start gap-2.5 text-white/80 text-sm"><Check className="mt-0.5 h-4 w-4 text-[#d0a7ff] flex-shrink-0" /> Paste a text or upload a screenshot</li>
            <li className="flex items-start gap-2.5 text-white/80 text-sm"><Check className="mt-0.5 h-4 w-4 text-[#d0a7ff] flex-shrink-0" /> Save conversations with a free account</li>
          </ul>
          <Link href="/#studio" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#6e5f7f] font-black text-sm text-white hover:border-[#d0a7ff]">Try it free <ArrowUpRight className="h-4 w-4" /></Link>
        </div>

        {/* Annual Plan — best value without a misleading weekly anchor */}
        <div className="relative flex flex-col bg-[#271c3a] border border-[#524761] rounded-3xl p-7">
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#d0a7ff] text-[#200932] px-4 py-1 rounded-full text-[10px] font-black tracking-wider whitespace-nowrap">
            SAVE {ANNUAL_SAVINGS_PERCENT}%
          </div>
          <div className="text-center mb-6 pt-2">
            <h3 className="text-xl font-black text-white mb-1">Annual</h3>
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-4xl font-black text-white">{PLAN_PRICES.annual.displayAmount}</span>
              <span className="text-white/30 text-sm">{PLAN_PRICES.annual.displayInterval}</span>
            </div>
            <p className="text-[#d0a7ff] text-xs font-bold mt-1.5">{ANNUAL_MONTHLY_EQUIVALENT_DISPLAY}/month — save {ANNUAL_SAVINGS_DISPLAY}</p>
          </div>
          <ul className="space-y-2.5 mb-7 flex-1">
            <li className="flex items-center gap-2.5 text-white/80 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Everything in Pro Monthly
            </li>
            <li className="flex items-center gap-2.5 text-white/80 text-sm">
              <Target className="h-4 w-4 text-emerald-400 flex-shrink-0" /> One annual payment
            </li>
            <li className="flex items-center gap-2.5 text-white/60 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Screenshot uploads and saved conversations
            </li>
            <li className="flex items-center gap-2.5 text-white/60 text-sm">
              <Check className="h-4 w-4 text-emerald-400 flex-shrink-0" /> Cancel renewal anytime
            </li>
          </ul>
          <Link
            href="/pricing?plan=annual&start=1"
            className="w-full py-3.5 border border-[#927aa9] bg-[#2e2739] text-white font-black text-sm rounded-xl hover:border-[#d0a7ff] transition-colors text-center block"
          >
            Get Annual →
          </Link>
        </div>
      </div>
    </>
  );
}

function ComparisonTable({ pass7Available }: { pass7Available: boolean }) {
  return (
    <section className="mx-auto mt-12 max-w-3xl rounded-3xl border border-[#524761] bg-[#20152f] p-5 sm:p-7" aria-labelledby="compare-plans">
      <p className="text-xs font-black uppercase tracking-[0.16em] text-[#d0a7ff]">THE DETAILS</p>
      <h2 id="compare-plans" className="mt-2 text-2xl font-black text-white">Free vs. Pro</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-left text-xs text-white/70 sm:text-sm">
          <caption className="sr-only">Compare the Free and Pro plans</caption>
          <thead><tr className="border-b border-white/10 text-xs uppercase tracking-wider text-white/50"><th scope="col" className="w-1/2 py-3 pr-4">Feature</th><th scope="col" className="w-1/4 px-2 py-3">Free</th><th scope="col" className="w-1/4 pl-2 py-3">Pro</th></tr></thead>
          <tbody>
            <tr className="border-b border-white/[0.06]"><th scope="row" className="py-4 pr-4 font-semibold text-white/85">Current public price</th><td className="px-3 py-4">$0</td><td className="pl-3 py-4">{pass7Available && <>{PLAN_PRICES.pass7.displayAmount} for 7 days, </>}$3.99 for 72 hours, {PLAN_PRICES.monthly.displayAmount}/mo ({FIRST_MONTH_PRICE_DISPLAY} first month with code {FIRST_MONTH_PROMO_CODE}), or {PLAN_PRICES.annual.displayAmount}/yr</td></tr>
            <tr className="border-b border-white/[0.06]"><th scope="row" className="py-4 pr-4 font-semibold text-white/85">Reply and coach uses</th><td className="px-3 py-4">{FREE_REPLY_LIMIT} per day</td><td className="pl-3 py-4">Unlimited</td></tr>
            <tr className="border-b border-white/[0.06]"><th scope="row" className="py-4 pr-4 font-semibold text-white/85">Reply options per generation</th><td className="px-3 py-4">1</td><td className="pl-3 py-4">3</td></tr>
            <tr><th scope="row" className="py-4 pr-4 font-semibold text-white/85">Save conversations</th><td className="px-3 py-4">With a free account</td><td className="pl-3 py-4">Included</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-white/55">Your free uses reset every 24 hours. The Weekend Pass ends automatically. Monthly and annual subscriptions renew automatically until cancelled.</p>
    </section>
  );
}

function ProUserView({ planType, passEnd }: { planType?: string; passEnd?: string }) {
  return (
    <div className="text-center mb-12">
      <div className="inline-flex items-center gap-2 bg-[#d0a7ff]/10 px-4 py-2 rounded-full mb-6 border border-[#d0a7ff]/20">
        <CheckCircle2 className="h-4 w-4 text-[#d0a7ff]" />
        <span className="text-[#d0a7ff] font-bold text-sm">Pro access active</span>
      </div>
      <h1 className="text-4xl md:text-5xl font-black text-white mb-4">
        You&apos;re Pro.
      </h1>
      <p className="text-lg text-white/50 mb-8">
        Unlimited access to Coach Mode, Intel, Strategy, and the verified pipeline.
      </p>
      
      <div className="bg-[#271c3a] border border-[#524761] rounded-3xl p-8 max-w-md mx-auto">
        <div className="flex items-center justify-center gap-2 mb-6">
          <Sparkles className="h-5 w-5 text-[#d0a7ff]" />
          <h2 className="text-xl font-black text-white">Your Pro Benefits</h2>
        </div>
        <ul className="space-y-3 text-left mb-6">
          <li className="flex items-center gap-3 text-white/80 text-sm">
            <Check className="h-4 w-4 text-[#d0a7ff] flex-shrink-0" />
            Unlimited replies + Coach Mode
          </li>
          <li className="flex items-center gap-3 text-white/80 text-sm">
            <Check className="h-4 w-4 text-[#d0a7ff] flex-shrink-0" />
            Intel sidebar — health, risk, timing
          </li>
          <li className="flex items-center gap-3 text-white/80 text-sm">
            <Check className="h-4 w-4 text-[#d0a7ff] flex-shrink-0" />
            V2 Verified pipeline + Strategy
          </li>
          <li className="flex items-center gap-3 text-white/80 text-sm">
            <Check className="h-4 w-4 text-[#d0a7ff] flex-shrink-0" />
            Simulated outcomes + confidence scores
          </li>
          <li className="flex items-center gap-3 text-white/80 text-sm">
            <Check className="h-4 w-4 text-[#d0a7ff] flex-shrink-0" />
            Unlimited decodes, openers &amp; revives
          </li>
        </ul>
        <p className="text-white/30 text-xs mb-4">
          Plan: <span className="text-[#d0a7ff] font-bold capitalize">{passEnd ? 'Weekend Pass' : planType || 'Pro'}</span>
        </p>
        {passEnd && <p className="mb-4 text-sm text-white/80">Pro until {passEnd} (local time). No renewal. Then you return to Free.</p>}
        <Link href="/app" className="block w-full py-3.5 bg-[#d0a7ff] text-[#200932] font-black text-sm rounded-xl hover:bg-[#ebd6ff] transition-colors text-center">
          Open Coach →
        </Link>
        {planType && <Link href="/billing" className="mt-3 inline-block min-h-11 px-3 py-3 text-sm font-semibold text-white/65 hover:text-white">View billing</Link>}
      </div>
    </div>
  );
}

function NonProHeader() {
  return (
    <div className="text-center mb-12">
      <div className="inline-flex items-center gap-2 bg-[#d0a7ff]/10 px-4 py-2 rounded-full mb-6 border border-[#d0a7ff]/20">
        <Crown className="h-4 w-4 text-[#d0a7ff]" />
        <span className="text-[#d0a7ff] font-bold text-sm">PLANS FOR YOUR NEXT MOVE</span>
      </div>
      <h1 className="text-4xl md:text-5xl font-black text-white mb-4">
        Say less. <span className="text-[#d0a7ff]">Text better.</span>
      </h1>
      <p className="text-lg text-white/50">
        Get reply ideas, follow-up suggestions, and a coach to help you think through your next move.
      </p>
      <p className="mt-3 text-sm text-white/55">The free plan includes {FREE_REPLY_LIMIT} free replies a day, no signup.</p>
    </div>
  );
}

function TrustBadges() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mt-10 text-white/25 text-xs font-medium">
      <span>✓ Secure payment</span>
      <span>✓ Cancel anytime</span>
      <span>✓ Instant access</span>
      <span>✓ {FREE_REPLY_LIMIT} free replies a day</span>
    </div>
  );
}

export default function PricingPage() {
  const pass7Available = isPass7Available();
  
  return (
    <div className="min-h-screen bg-[#100b1c] relative overflow-hidden">
      {/* Ambient background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-[#ce97ff]/[0.07] blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-[#7e4fb1]/[0.06] blur-[120px]" />
      </div>

      {/* Header */}
      <nav className="relative z-10 container mx-auto px-4 py-3 sm:py-6">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="Back to home" className="-m-2 flex min-h-11 min-w-11 items-center justify-center gap-2 p-2 text-white/60 hover:text-white transition-all">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden text-sm font-medium sm:inline">Home</span>
          </Link>
          <Link href="/" aria-label="Text Wingman home" className="inline-flex items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight sm:text-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d0a7ff] text-[#200932]"><Send className="h-5 w-5" strokeWidth={2.4} /></span>
            <span>text<span className="text-[#d0a7ff]">wingman</span><span className="text-white/45">.app</span></span>
          </Link>
          <div className="min-w-11">
            <Suspense fallback={<span className="inline-flex min-h-11 items-center whitespace-nowrap text-white/70 hover:text-white hover:bg-white/[0.06] rounded-xl px-3 text-sm font-semibold transition-all">Sign Up</span>}>
              <PricingClient pass7Available={pass7Available} />
            </Suspense>
          </div>
        </div>
      </nav>

      <main className="relative z-10 container mx-auto px-4 py-6 sm:py-12">
        <div className="max-w-4xl mx-auto">
          {/* Server-rendered plan cards for initial HTML */}
          <NonProHeader />
          <div className="flex flex-col">
            <PlanCards pass7Available={pass7Available} />
          </div>
          <ComparisonTable pass7Available={pass7Available} />
          <TrustBadges />
        </div>
      </main>
    </div>
  );
}
