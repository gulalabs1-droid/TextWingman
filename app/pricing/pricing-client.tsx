'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { captureAttribution, readFirstTouch, track } from '@/lib/analytics';
import { useToast } from '@/hooks/use-toast';
import { FIRST_MONTH_PROMO_CODE } from '@/lib/pricing';

type PlanType = 'monthly' | 'weekly' | 'annual' | 'weekend' | 'pass7';

const guestEnabled = process.env.NEXT_PUBLIC_GUEST_PASS === 'on';

export function PricingClient({ pass7Available }: { pass7Available: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);
  const autoCheckoutRef = useRef(false);
  
  const [user, setUser] = useState<{ email: string; id: string } | null>(null);
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  
  const getSupabase = () => {
    if (!supabaseRef.current) supabaseRef.current = createClient();
    return supabaseRef.current;
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const attribution = captureAttribution();
    track('pricing_viewed', {
      source: typeof attribution.utm_source === 'string' ? attribution.utm_source : 'direct',
      from: typeof attribution.src === 'string' ? attribution.src : undefined,
    });

    const checkAuth = async () => {
      const { data: { user }, error: authError } = await getSupabase().auth.getUser();
      if (authError && authError.name !== 'AuthSessionMissingError') throw authError;
      setUser(user ? { email: user.email || '', id: user.id } : null);
      
      const plan = params.get('plan') as PlanType | null;
      if (!user && params.get('start') === '1' && plan && ['monthly','annual','pass7','weekend'].includes(plan) && !autoCheckoutRef.current) {
        autoCheckoutRef.current = true;
        void handleCheckout(plan, params.get('promo'), false);
        return;
      }
      if (user) {
        const claim = params.get('pass') === 'claim';
        if (claim) {
          const claimRes = await fetch('/api/pass/claim', { method: 'POST' });
          if (claimRes.ok) {
            try { localStorage.removeItem('tw-pass-attempt'); } catch {}
          }
        }
        const res = await fetch('/api/usage', { cache: 'no-store' });
        if (!res.ok) throw new Error('Could not verify plan access');
        const data = await res.json();
        if (typeof data.isPro !== 'boolean') throw new Error('Invalid plan response');
        setIsPro(data.isPro);
        if (data.isPro && params.get('pass') === 'return') {
          setCheckingAuth(false);
          return;
        }
        if (data.isPro && params.get('start') === '1') {
          window.location.replace('/app');
          return;
        }
        if (params.get('pass') === 'return') return;
        
        // Auto-checkout if start=1 and plan specified
        const startAuto = params.get('start') === '1';
        const autoPlan = params.get('plan') as PlanType | null;
        const autoPromo = params.get('promo');
        const validPlans: PlanType[] = ['monthly', 'annual', 'weekend', 'pass7'];
        if (startAuto && autoPlan && validPlans.includes(autoPlan) && !autoCheckoutRef.current && !data.isPro) {
          autoCheckoutRef.current = true;
          window.history.replaceState({}, '', window.location.pathname);
          void handleCheckout(autoPlan, autoPromo, true);
        }
      }
      
      setCheckingAuth(false);
    };
    checkAuth().catch(() => {
      if (params.get('start') === '1' && !autoCheckoutRef.current) {
        track('checkout_failed', { plan: params.get('plan'), reason: 'account_check_failed' });
        toast({ title: 'Could not verify your account', description: 'Checkout did not start. Refresh to retry or contact support.', variant: 'destructive' });
      }
      setCheckingAuth(false);
    });
  }, [searchParams]);

  const handleCheckout = async (plan: PlanType, promo?: string | null, authenticated = Boolean(user)) => {
    const attribution = captureAttribution();
    const source = typeof attribution.utm_source === 'string' ? attribution.utm_source : 'direct';
    const guest = guestEnabled && (plan === 'weekend' || plan === 'pass7') && !authenticated;
    
    if (!authenticated && !guest) {
      track('signup_cta_clicked', { from: 'pricing', plan, source });
      const pricingParams = new URLSearchParams();
      pricingParams.set('plan', plan);
      pricingParams.set('start', '1');
      if (promo) pricingParams.set('promo', promo);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'video_id', 'src'].forEach((key) => {
        const value = attribution[key as keyof typeof attribution];
        if (typeof value === 'string' && value) pricingParams.set(key, value);
      });
      const destination = `/pricing?${pricingParams.toString()}`;
      const loginParams = new URLSearchParams({ mode: 'signup', redirect: destination, plan });
      window.location.href = `/login?${loginParams.toString()}`;
      return;
    }

    setLoading(plan);
    
    // Auto-apply FIRSTMONTH promo for monthly plan if no other promo specified
    const effectivePromo = plan === 'monthly' && !promo ? FIRST_MONTH_PROMO_CODE : promo;
    
    track('checkout_started', { plan, trial: false, from: 'pricing', source, promo: effectivePromo || undefined });
    try {
      let attempt;
      if (guest) {
        const key = 'tw-pass-attempt';
        attempt = localStorage.getItem(key) || crypto.randomUUID();
        localStorage.setItem(key, attempt);
      }
      const firstTouch = readFirstTouch();
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, promo: effectivePromo || undefined, attempt, analytics: { attribution, firstTouch } }),
      });

      const data = await res.json();
      if (guest && data.expired) localStorage.removeItem('tw-pass-attempt');
      if (data.url) {
        track('checkout_viewed', { plan, trial: false, source });
        window.location.href = data.url;
      } else {
        track('checkout_failed', { plan, trial: false, source, reason: data.error || 'missing_url' });
        toast({ title: 'Could not start checkout', description: typeof data.error === 'string' ? data.error : 'Please try again.', variant: 'destructive' });
      }
    } catch {
      track('checkout_failed', { plan, trial: false, source, reason: 'network_error' });
      toast({ title: 'Error', description: 'Something went wrong', variant: 'destructive' });
    } finally {
      setLoading(null);
    }
  };

  const handleSignOut = async () => {
    await getSupabase().auth.signOut();
    window.location.href = '/login';
  };

  if (checkingAuth) {
    return <span className="inline-flex min-h-11 items-center whitespace-nowrap text-white/60 text-sm">...</span>;
  }

  if (user) {
    return (
      <button onClick={handleSignOut} className="inline-flex min-h-11 items-center whitespace-nowrap px-2 text-white/60 hover:text-white text-sm font-medium transition-colors">
        Sign Out
      </button>
    );
  }

  return (
    <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap text-white/70 hover:text-white hover:bg-white/[0.06] rounded-xl px-3 text-sm font-semibold transition-all">
      Sign Up
    </Link>
  );
}

export function PassReceipt() {
  const params = useSearchParams();
  const [replies, setReplies] = useState<string[]>([]);
  const [status, setStatus] = useState('Verifying your payment. Please do not pay again.');
  const [active, setActive] = useState(false);
  const returning = params.get('pass') === 'return';
  useEffect(() => {
    if (!returning) return;
    const controller = new AbortController();
    const signal = controller.signal;
    async function verify() {
      for (let i=0; i<4; i++) {
        const usage = await fetch('/api/usage', {cache:'no-store', signal});
        const access = usage.ok && await usage.json();
        if (access?.isPro && access.passExpires) {
          setStatus('Pro is active until ' + new Date(access.passExpires).toLocaleString() + '. No renewal.');
          setActive(true);
          // A missing or expired preview does not undo verified access.
          try {
            const result = await fetch('/api/pass/replies', {method:'POST', signal});
            if (result.ok) setReplies((await result.json()).replies.map((r:{text:string})=>r.text));
          } catch {
            if (!signal.aborted) setStatus(previous => previous + ' Drafts could not load. Open Coach or refresh to retry.');
          }
          return;
        }
        await new Promise(resolve=>setTimeout(resolve,1500));
      }
      setStatus('Payment not verified yet. Refresh or sign in with the account used at checkout. Do not pay again.');
    }
    verify().catch(()=>{if (!signal.aborted) setStatus('Refresh to verify payment. Do not pay again.');});
    return ()=>controller.abort();
  },[returning]);
  if (!returning) return null;
  return <section className="mb-8 rounded-3xl border border-brand/30 p-6" aria-live="polite">
    <h1 className="text-2xl font-bold">{status}</h1>
    {replies.map((reply,i)=><p key={i} className="my-3 select-all rounded-xl bg-white/10 p-4">{reply}</p>)}
    <Link className="inline-block py-4 font-bold text-brand" href={active?'/app':'/contact'}>{active?'Open Coach':'Contact support'}</Link>
  </section>;
}
