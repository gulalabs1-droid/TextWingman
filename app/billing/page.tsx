'use client';
import { PassStatus, usePassStatus } from '@/components/PassStatus';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { ArrowLeft, CreditCard, Calendar, CheckCircle, Clock, Mail, Download, Crown, Loader2 } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { createClient } from '@/lib/supabase/client';
import { SUPPORT_EMAIL } from '@/lib/contact';
import { BILLING_STATUSES, billingStatusLabel, needsBillingHelp, type BillingStatus } from '@/lib/billing-display';

function getSupabase() {
  return createClient();
}

type Subscription = {
  plan_type: 'monthly' | 'weekly' | 'annual' | 'unknown';
  status: BillingStatus;
  current_period_end: string | null;
  created_at: string;
  stripe_subscription_id?: string;
} | null;

export default function BillingPage() {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const pass = usePassStatus(user?.id);
  const [subscription, setSubscription] = useState<Subscription>(null);
  const [loading, setLoading] = useState(true);
  const [billingError, setBillingError] = useState(false);
  const [multipleSubscriptions, setMultipleSubscriptions] = useState(false);
  const [daysActive, setDaysActive] = useState(0);
  const { toast } = useToast();

  useEffect(() => {
    checkUser();
  }, []);

  const checkUser = async () => {
    try {
      const { data: { user } } = await getSupabase().auth.getUser();
      if (user) {
        setUser({ id: user.id, email: user.email || '' });
        await fetchSubscription(user.id);
      }
    } catch (error) {
      console.error('Error checking user:', error);
      setBillingError(true);
    } finally {
      setLoading(false);
    }
  };

  const fetchSubscription = async (userId: string) => {
    try {
      const { data, error } = await getSupabase()
        .from('subscriptions')
        .select('plan_type, status, current_period_end, created_at, stripe_subscription_id')
        .eq('user_id', userId)
        .in('status', BILLING_STATUSES)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      if (data?.length) {
        const current = data.find((item: { status: BillingStatus }) => item.status === 'active' || item.status === 'trialing') || data[0];
        setSubscription(current as Subscription);
        setMultipleSubscriptions(data.length > 1);
        // Calculate days active
        const startDate = new Date(current.created_at);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - startDate.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        setDaysActive(diffDays);
      }
    } catch (error) {
      console.error('Error fetching subscription:', error);
      setBillingError(true);
    }
  };

  const getPlanLabel = (planType: string) => {
    switch (planType) {
      case 'monthly': return 'Pro Monthly';
      case 'weekly': return 'Pro Weekly';
      case 'annual': return 'Pro Annual';
      default: return 'Pro';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-white" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center">
        <Card className="bg-white/95 backdrop-blur rounded-3xl p-8 text-center">
          <p className="text-gray-700 mb-4">Please sign in to view billing</p>
          <Button asChild>
            <Link href="/login?redirect=%2Fbilling">Sign In</Link>
          </Button>
        </Card>
      </div>
    );
  }

  const hasStripeSubscription = Boolean(subscription?.stripe_subscription_id?.startsWith('sub_'));
  const billingNeedsAttention = Boolean(subscription && (needsBillingHelp(subscription.status) || !hasStripeSubscription || multipleSubscriptions));
  const statusLabel = subscription && (hasStripeSubscription ? billingStatusLabel(subscription.status) : 'Verification needed');

  return (
    <div className="min-h-screen bg-ink">
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <Link href="/profile" className="flex items-center gap-2 text-white/80 hover:text-white">
            <ArrowLeft className="h-5 w-5" />
            Back
          </Link>
          <Logo />
        </div>

        <h1 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          <CreditCard className="h-6 w-6" />
          Billing & Receipts
        </h1>

        {!pass || pass.failed || pass.end ? <PassStatus status={pass} /> : subscription ? (
          <div className="space-y-6">
            {billingNeedsAttention && (
              <div role="status" className="rounded-2xl border border-amber-300/40 bg-amber-950/50 p-4 text-sm text-amber-100">
                {multipleSubscriptions ? 'More than one billing record needs review. Contact us before starting another subscription.' : 'This billing record needs attention. Contact us for help before starting another subscription.'}{' '}
                <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Text%20Wingman%20billing%20help`}>Contact support</a>
              </div>
            )}
            {/* Current Plan Card */}
            <Card className={`bg-gradient-to-r ${billingNeedsAttention ? 'from-amber-700 to-orange-800' : 'from-green-500 to-emerald-500'} text-white rounded-3xl overflow-hidden`}>
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                    <Crown className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-bold text-xl">{hasStripeSubscription ? getPlanLabel(subscription.plan_type) : 'Billing record'}</p>
                    <p className="text-white/80">{hasStripeSubscription ? 'See Stripe for your billed amount' : 'Billing details need verification'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-green-100">
                  <CheckCircle className="h-4 w-4" />
                  <span>{statusLabel}</span>
                </div>
              </CardContent>
            </Card>

            {/* Billing Details */}
            <Card className="bg-white/10 backdrop-blur border-white/20 rounded-3xl">
              <CardContent className="p-6 space-y-4">
                <h2 className="font-bold text-white text-lg">Subscription Details</h2>
                
                <div className="space-y-3">
                  <div className="flex justify-between items-center py-2 border-b border-white/10">
                    <span className="text-white/60 flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      Start Date
                    </span>
                    <span className="text-white font-medium">
                      {new Date(subscription.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  
                  {hasStripeSubscription && subscription.current_period_end && (subscription.status === 'active' || subscription.status === 'trialing') && <div className="flex justify-between items-center py-2 border-b border-white/10">
                    <span className="text-white/60 flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      {subscription.status === 'trialing' ? 'Trial period ends' : 'Current period ends'}
                    </span>
                    <span className="text-white font-medium">
                      {new Date(subscription.current_period_end).toLocaleDateString()}
                    </span>
                  </div>}
                  
                  <div className="flex justify-between items-center py-2">
                    <span className="text-white/60 flex items-center gap-2">
                      <CheckCircle className="h-4 w-4" />
                      Status
                    </span>
                    <span className="text-white font-medium">{statusLabel}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Days Active - Value Reinforcement */}
            {daysActive > 0 && (
              <Card className="bg-brand/20 backdrop-blur border-brand/30 rounded-3xl">
                <CardContent className="p-6 text-center">
                  <p className="text-brand-soft text-sm mb-1">Your billing record was created</p>
                  <p className="text-white text-3xl font-bold">{daysActive} {daysActive === 1 ? 'day' : 'days'} ago</p>
                </CardContent>
              </Card>
            )}

            {/* Receipts Section */}
            {hasStripeSubscription && <Card className="bg-white/10 backdrop-blur border-white/20 rounded-3xl">
              <CardContent className="p-6 space-y-4">
                <h2 className="font-bold text-white text-lg flex items-center gap-2">
                  <Download className="h-5 w-5" />
                  Receipts
                </h2>
                
                <div className="flex items-center gap-2 text-green-400 text-sm">
                  <Mail className="h-4 w-4" />
                  <span>Receipts are emailed automatically to {user.email}</span>
                </div>
                
                <p className="text-white/50 text-sm">
                  Your payment receipts are sent to your email after each successful charge. 
                  Check your inbox (and spam folder) for receipts from Stripe.
                </p>

                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Receipt Request - ${user.email}`)}&body=${encodeURIComponent(
                    `Hi, I'd like to request a copy of my receipt.\n\nEmail: ${user.email}\nPlan: ${getPlanLabel(subscription.plan_type)}\n\nThank you!`
                  )}`}
                  className="inline-flex items-center gap-2 text-brand hover:text-white text-sm transition-colors"
                >
                  <Mail className="h-4 w-4" />
                  Need a receipt? Contact us
                </a>
              </CardContent>
            </Card>}

            {/* Manage via Stripe Portal */}
            {hasStripeSubscription && <div className="text-center pt-4 space-y-3">
              <button
                onClick={async () => {
                  try {
                    const res = await fetch('/api/stripe/portal', { method: 'POST' });
                    const data = await res.json();
                    if (data.url) {
                      window.location.href = data.url;
                    } else {
                      toast({ title: 'Error', description: 'Could not open billing portal', variant: 'destructive' });
                    }
                  } catch {
                    toast({ title: 'Error', description: 'Could not open billing portal', variant: 'destructive' });
                  }
                }}
                className="text-brand hover:text-white text-sm font-medium transition-colors"
              >
                Manage subscription in Stripe →
              </button>
            </div>}
          </div>
        ) : billingError ? (
          <Card className="bg-white/10 backdrop-blur border-white/20 rounded-3xl">
            <CardContent className="p-8 text-center text-white">
              <p>We couldn&apos;t verify your billing details right now.</p>
              <a className="underline" href={`mailto:${SUPPORT_EMAIL}?subject=Text%20Wingman%20billing%20help`}>Contact support</a>
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-white/10 backdrop-blur border-white/20 rounded-3xl">
            <CardContent className="p-8 text-center">
              <CreditCard className="h-12 w-12 text-brand mx-auto mb-4" />
              <p className="text-white font-medium mb-2">No active subscription</p>
              <p className="text-brand-soft text-sm mb-4">Upgrade to Pro to see billing details</p>
              <Button asChild className="bg-brand hover:bg-brand-soft text-brand-ink rounded-xl">
                <Link href="/pricing">View Plans</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
