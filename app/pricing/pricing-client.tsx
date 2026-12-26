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
        
        // Auto-checkout if start=1 and plan specified
        const startAuto = params.get('start') === '1';
        const autoPlan = params.get('plan') as PlanType | null;
        const autoPromo = params.get('promo');
        const validPlans: PlanType[] = ['monthly', 'annual', 'weekend', 'pass7'];
        if (startAuto && autoPlan && validPlans.includes(autoPlan) && !autoCheckoutRef.current && !data.isPro) {
          autoCheckoutRef.current = true;
          window.history.replaceState({}, '', window.location.pathname);
          void handleCheckout(autoPlan, autoPromo);
        }
      }
      
      setCheckingAuth(false);
    };
    checkAuth().catch(() => {
      setCheckingAuth(false);
    });
  }, []);

  const handleCheckout = async (plan: PlanType, promo?: string | null) => {
    const attribution = captureAttribution();
    const source = typeof attribution.utm_source === 'string' ? attribution.utm_source : 'direct';
    const guest = guestEnabled && plan === 'weekend' && !user;
    
    if (!user && !guest) {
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
