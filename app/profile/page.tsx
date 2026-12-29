'use client';
import { PassStatus, usePassStatus } from '@/components/PassStatus';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useToast } from '@/components/ui/use-toast';
import { ArrowLeft, Mail, Lock, Loader2, LogOut, Crown, Sparkles, Clock, MessageCircle, Trash2, AlertTriangle, ChevronRight, Shield, Zap, Star, Activity } from 'lucide-react';
import { Logo } from '@/components/Logo';
import AppNav from '@/components/AppNav';
import { createClient } from '@/lib/supabase/client';
import { PLAN_PRICES } from '@/lib/pricing';

function getSupabase() {
  return createClient();
}

type User = { id: string; email: string };
type HistoryItem = { id: string; their_message: string; generated_replies: { tone: string; text: string }[]; created_at: string };
type SavedThread = { id: string; name: string; type: string; updated_at: string; message_count: number; last_message: any };
type Subscription = { plan_type: 'monthly' | 'weekly' | 'annual' | 'unknown'; status: 'active' | 'trialing' | 'canceled' | 'past_due'; current_period_end: string } | null;
type Entitlement = { tier: 'free' | 'pro' | 'elite'; source: string } | null;
type StyleStats = {
  favoriteTone: string | null;
  avgWordCount: number;
  totalCopies: number;
  hasData: boolean;
  week?: { used: number; answered: number; reported: number; bestStyle: string | null } | null;
  styleDna?: {
    sampleCount: number;
    confidence: number;
    averageWordCount: number;
    questionRate: number;
    exclamationRate: number;
    emojiRate: number;
    lowercaseRate: number;
  };
} | null;

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const pass = usePassStatus(user?.id);
  const [subscription, setSubscription] = useState<Subscription>(null);
  const [entitlement, setEntitlement] = useState<Entitlement>(null);
  const [styleStats, setStyleStats] = useState<StyleStats>(null);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [savedThreads, setSavedThreads] = useState<SavedThread[]>([]);
  const [suggestion, setSuggestion] = useState('');
  const [suggestionSubmitting, setSuggestionSubmitting] = useState(false);
  const [suggestionSubmitted, setSuggestionSubmitted] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteChats, setConfirmDeleteChats] = useState(false);
  const [deletingChats, setDeletingChats] = useState(false);
  const { toast } = useToast();

  const handleDeleteAllChats = async () => {
    setDeletingChats(true);
    try {
      const res = await fetch('/api/threads?all=1', { method: 'DELETE' });
      if (!res.ok) throw new Error('delete failed');
      setSavedThreads([]);
      setConfirmDeleteChats(false);
      toast({ title: 'All chats deleted' });
    } catch {
      toast({ title: "Couldn't delete your chats", description: 'Try again in a moment.', variant: 'destructive' });
    } finally {
      setDeletingChats(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await fetch('/api/account/delete', { method: 'DELETE' });
      if (res.ok) {
        await getSupabase().auth.signOut();
        window.location.href = '/';
      } else {
        const data = await res.json();
        toast({ title: 'Error', description: data.error || 'Failed to delete account', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Something went wrong. Please try again.', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  const handleSuggestionSubmit = async () => {
    if (!suggestion.trim()) return;
    setSuggestionSubmitting(true);
    try {
      const res = await fetch('/api/suggestions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ suggestion: suggestion.trim() }) });
      if (res.ok) {
        setSuggestionSubmitted(true);
        setSuggestion('');
        toast({ title: 'Thanks for sharing!', description: 'Your feedback helps shape what we build next.' });
      }
    } catch { console.error('Failed to submit suggestion'); }
    finally { setSuggestionSubmitting(false); }
  };

  useEffect(() => { checkUser(); }, []);

  const checkUser = async () => {
    try {
      const { data: { user } } = await getSupabase().auth.getUser();
      if (user) {
        setUser({ id: user.id, email: user.email || '' });
        fetchHistory(user.id);
        fetchSavedThreads();
        fetchSubscription(user.id);
        fetchEntitlement(user.id);
        fetchStyleStats();
      }
    } catch { console.error('Error checking user'); }
    finally { setLoading(false); }
  };

  const fetchStyleStats = async () => {
    try {
      const res = await fetch('/api/style-stats', { cache: 'no-store' });
      if (res.ok) setStyleStats(await res.json());
    } catch { /* Style learning is additive and should not block profile loading. */ }
  };

  const fetchSubscription = async (userId: string) => {
    try {
      const { data, error } = await getSupabase().from('subscriptions').select('plan_type, status, current_period_end').eq('user_id', userId).in('status', ['active', 'trialing']).maybeSingle();
      if (data && !error) setSubscription(data);
    } catch { console.error('Error fetching subscription'); }
  };

  const fetchEntitlement = async (userId: string) => {
    try {
      const { data, error } = await getSupabase().from('entitlements').select('tier, source').eq('user_id', userId).maybeSingle();
      if (data && !error) setEntitlement(data);
    } catch { console.error('Error fetching entitlement'); }
  };

  const fetchHistory = async (userId: string) => {
    try {
      const { data, error } = await getSupabase().from('reply_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20);
      if (error) throw error;
      setHistory(data || []);
    } catch { console.error('Error fetching history'); }
  };

  const fetchSavedThreads = async () => {
    try {
      const res = await fetch('/api/threads');
      if (res.ok) {
        const data = await res.json();
        setSavedThreads(data.threads || []);
      }
    } catch { console.error('Error fetching threads'); }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      if (isSignUp) {
        const { error } = await getSupabase().auth.signUp({ email, password });
        if (error) throw error;
        toast({ title: 'Check your email', description: 'We sent you a confirmation link' });
      } else {
        const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.user) {
          setUser({ id: data.user.id, email: data.user.email || '' });
          fetchHistory(data.user.id);
          fetchStyleStats();
          toast({ title: 'Welcome back!', description: 'You are now signed in' });
        }
      }
    } catch (error: unknown) {
      toast({ title: 'Error', description: (error as Error).message || 'Authentication failed', variant: 'destructive' });
    } finally { setAuthLoading(false); }
  };

  const handleSignOut = async () => {
    await getSupabase().auth.signOut();
    setUser(null);
    setHistory([]);
    toast({ title: 'Signed out', description: 'See you next time!' });
  };

  const isPro = Boolean(pass?.end) || entitlement?.tier === 'pro' || entitlement?.tier === 'elite' || subscription?.status === 'active' || subscription?.status === 'trialing';
  const planLabel = pass?.end ? '7-Day Pass' : !pass || pass.failed ? 'Checking' : entitlement?.tier === 'elite' ? 'Owner' : entitlement?.tier === 'pro' ? 'Pro' : (subscription?.status === 'active' || subscription?.status === 'trialing') ? (subscription?.status === 'trialing' ? 'Trial' : 'Pro') : 'Free';
  const planGradient = entitlement?.tier === 'elite' ? 'from-yellow-500 to-orange-500' : isPro ? 'from-emerald-500 to-cyan-500' : 'from-brand to-brand';

  if (loading) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center">
        <Loader2 className="h-6 w-6 text-brand animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink relative">
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute w-[500px] h-[500px] rounded-full top-[-15%] left-[-10%]" style={{ background: 'rgba(188, 115, 255,0.07)', filter: 'blur(120px)' }} />
        <div className="absolute w-[400px] h-[400px] rounded-full bottom-[-10%] right-[-10%]" style={{ background: 'rgba(188, 115, 255,0.04)', filter: 'blur(120px)' }} />
      </div>

      <div className="relative z-10 max-w-lg mx-auto px-4 py-8 pb-28">
        {/* Nav */}
        <div className="flex items-center justify-between mb-8">
          <Link href="/app" aria-label="Back to Coach" className="w-11 h-11 rounded-2xl border border-white/[0.08] bg-white/[0.04] flex items-center justify-center text-white/60 hover:text-white/80 transition-all active:scale-90">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <Link href="/app" className="transition-transform hover:scale-105">
            <Logo size="sm" showText={true} />
          </Link>
          <div className="w-11" />
        </div>

        {!user ? (
          /* Auth Form */
          <div className="rounded-3xl border border-white/[0.08] p-8 space-y-6" style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(40px)' }}>
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-brand flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(188, 115, 255,0.18)]">
                <Crown className="h-7 w-7 text-brand-ink" />
              </div>
              <h1 className="text-white font-black text-xl">{isSignUp ? 'Create Account' : 'Welcome Back'}</h1>
              <p className="text-white/60 text-sm">{isSignUp ? 'Sign up to save your history' : 'Sign in to access your account'}</p>
            </div>
            <form onSubmit={handleAuth} className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
                <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required
                  className="w-full pl-10 pr-4 h-12 rounded-xl bg-white/[0.06] border border-white/[0.10] text-white placeholder-white/40 text-base md:text-sm focus:outline-none focus:border-brand/40 transition-all" />
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/50" />
                <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
                  className="w-full pl-10 pr-4 h-12 rounded-xl bg-white/[0.06] border border-white/[0.10] text-white placeholder-white/40 text-base md:text-sm focus:outline-none focus:border-brand/40 transition-all" />
              </div>
              <button type="submit" disabled={authLoading}
                className="w-full h-12 rounded-xl bg-brand text-brand-ink font-black text-sm shadow-[0_4px_20px_rgba(188, 115, 255,0.18)] transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2">
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : isSignUp ? 'Create Account' : 'Sign In'}
              </button>
            </form>
            <p className="text-center">
              <button onClick={() => setIsSignUp(!isSignUp)} className="min-h-11 px-2 text-brand hover:text-brand transition-colors text-sm font-medium">
                {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </button>
            </p>
          </div>
        ) : (
          <div className="space-y-4">

            {/* Profile row */}
            <div className="rounded-3xl border border-white/[0.08] p-5 flex items-center gap-4" style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(40px)' }}>
              <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${planGradient} flex items-center justify-center shadow-[0_0_20px_rgba(188, 115, 255,0.2)] shrink-0`}>
                <span className="text-white font-black text-xl">{user.email[0].toUpperCase()}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white font-bold text-sm truncate">{user.email}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className={`text-[11px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r ${planGradient} text-white`}>{planLabel}</span>
                  {subscription?.current_period_end && isPro && (() => {
                    const daysLeft = Math.ceil((new Date(subscription.current_period_end).getTime() - Date.now()) / 86400000);
                    return daysLeft <= 7
                      ? <span key="days" className={`text-[11px] font-bold ${daysLeft <= 1 ? 'text-red-400' : daysLeft <= 3 ? 'text-orange-400' : 'text-white/40'}`}>{daysLeft <= 0 ? 'Expires today' : `${daysLeft}d left`}</span>
                      : <span key="renews" className="text-white/50 text-[11px]">Renews {new Date(subscription.current_period_end).toLocaleDateString()}</span>;
                  })()}
                </div>
              </div>
              <button onClick={handleSignOut} className="flex min-h-11 items-center gap-1.5 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-white/60 hover:text-white/80 hover:border-white/[0.15] text-xs font-bold transition-all active:scale-95 shrink-0">
                <LogOut className="h-3.5 w-3.5" /> Out
              </button>
            </div>

            {/* Plan banner */}
            {!pass || pass.failed || pass.end ? <PassStatus status={pass} /> : entitlement?.tier === 'elite' ? (
              <div className="rounded-2xl p-4 border border-yellow-500/25 bg-yellow-500/10 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(251,191,36,0.3)]"><Crown className="h-5 w-5 text-white" /></div>
                <div><p className="text-yellow-300 font-black text-sm">Owner Access</p><p className="text-white/60 text-xs">Full access to everything</p></div>
              </div>
            ) : isPro ? (
              <div className="rounded-2xl p-4 border border-emerald-500/20 bg-emerald-500/10 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(52,211,153,0.3)]"><Shield className="h-5 w-5 text-white" /></div>
                  <div><p className="text-emerald-300 font-black text-sm">Pro Member</p><p className="text-white/60 text-xs">Unlimited replies unlocked</p></div>
                </div>
                {subscription && <span className="text-emerald-300/60 text-xs font-bold">{subscription.plan_type === 'monthly' ? `${PLAN_PRICES.monthly.displayAmount}/mo` : subscription.plan_type === 'weekly' ? `${PLAN_PRICES.weekly.displayAmount}/wk` : subscription.plan_type === 'annual' ? `${PLAN_PRICES.annual.displayAmount}/yr` : 'Plan unavailable'}</span>}
              </div>
            ) : (
              <Link href="/pricing" className="rounded-2xl p-4 border border-brand/20 bg-brand/10 flex items-center justify-between group hover:border-brand/40 transition-all">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(188, 115, 255,0.18)]"><Zap className="h-5 w-5 text-brand-ink" /></div>
                  <div><p className="text-brand font-black text-sm">Upgrade to Pro</p><p className="text-white/60 text-xs">Unlimited replies + strategy</p></div>
                </div>
                <span className="text-brand font-black text-sm">From {PLAN_PRICES.pass7.displayAmount} →</span>
              </Link>
            )}

            {/* Your week: replies used, answers reported, and the style that's landing. */}
            {styleStats?.week && (
              <div className="rounded-2xl border border-brand/20 bg-brand/[0.05] p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-brand/80">Your week</p>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-2xl font-black text-cream">{styleStats.week.used}</p>
                    <p className="text-xs text-sage">{styleStats.week.used === 1 ? 'reply used' : 'replies used'}</p>
                  </div>
                  <div>
                    <p className="text-2xl font-black text-cream">
                      {styleStats.week.reported ? `${styleStats.week.answered} of ${styleStats.week.reported}` : '—'}
                    </p>
                    <p className="text-xs text-sage">{styleStats.week.reported ? 'got an answer' : 'tell Coach when they reply'}</p>
                  </div>
                </div>
                {styleStats.week.bestStyle && (
                  <p className="mt-3 text-sm text-cream/90">
                    <span className="font-bold capitalize">{styleStats.week.bestStyle}</span> replies are landing best for you this week.
                  </p>
                )}
              </div>
            )}

            {/* Style DNA — derived from choices, edits, and confirmed sends, never generated candidates. */}
            <div className="rounded-2xl border border-cyan-400/15 bg-cyan-400/[0.05] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15"><Activity className="h-4 w-4 text-cyan-300" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-black text-cyan-200">Style DNA</p>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300/55">{styleStats?.styleDna?.confidence || 0}% confidence</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/40">Learns from the replies you actually choose, edit, and send.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.04] p-2.5"><p className="text-[11px] uppercase tracking-wider text-white/50">Samples</p><p className="mt-1 text-sm font-black text-white/80">{styleStats?.styleDna?.sampleCount || 0}</p></div>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.04] p-2.5"><p className="text-[11px] uppercase tracking-wider text-white/50">Words</p><p className="mt-1 text-sm font-black text-white/80">{styleStats?.styleDna?.averageWordCount || '--'}</p></div>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.04] p-2.5"><p className="text-[11px] uppercase tracking-wider text-white/50">Questions</p><p className="mt-1 text-sm font-black text-white/80">{styleStats?.styleDna ? `${styleStats.styleDna.questionRate}%` : '--'}</p></div>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.04] p-2.5"><p className="text-[11px] uppercase tracking-wider text-white/50">Favorite</p><p className="mt-1 truncate text-sm font-black text-white/80">{styleStats?.favoriteTone || '--'}</p></div>
              </div>
              <p className="text-[11px] text-white/50">No raw conversations are stored in Style DNA.</p>
            </div>

            {/* Quick links */}
            <div className="rounded-2xl border border-white/[0.08] overflow-hidden divide-y divide-white/[0.06]" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <Link href="/changelog" className="flex items-center justify-between px-5 py-4 hover:bg-white/[0.04] transition-all group">
                <div className="flex items-center gap-3"><Sparkles className="h-4 w-4 text-brand" /><span className="text-white/70 text-sm font-medium">What&apos;s new</span></div>
                <ChevronRight className="h-4 w-4 text-white/45 group-hover:text-white/40 transition-colors" />
              </Link>
              {isPro && (
                <Link href="/billing" className="flex items-center justify-between px-5 py-4 hover:bg-white/[0.04] transition-all group">
                  <div className="flex items-center gap-3"><Star className="h-4 w-4 text-emerald-400" /><span className="text-white/70 text-sm font-medium">Billing & Receipts</span></div>
                  <ChevronRight className="h-4 w-4 text-white/45 group-hover:text-white/40 transition-colors" />
                </Link>
              )}
              <a href={`mailto:gulalabs1@gmail.com?subject=Text Wingman Feedback&body=${encodeURIComponent(`\n\n---\nUser: ${user.email}\nPlan: ${planLabel}\nBrowser: ${typeof window !== 'undefined' ? navigator.userAgent : 'Unknown'}`)}`}
                className="flex items-center justify-between px-5 py-4 hover:bg-white/[0.04] transition-all group">
                <div className="flex items-center gap-3"><MessageCircle className="h-4 w-4 text-cyan-400" /><span className="text-white/70 text-sm font-medium">Report an Issue</span></div>
                <ChevronRight className="h-4 w-4 text-white/45 group-hover:text-white/40 transition-colors" />
              </a>
            </div>

            {/* Unified History — saved threads + coach sessions */}
            <div className="space-y-3">
              <p className="text-white/50 text-[10px] font-mono font-bold tracking-[0.4em] px-1 flex items-center gap-2"><Clock className="h-3 w-3" />HISTORY</p>
              {savedThreads.length === 0 && history.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] p-8 text-center space-y-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
                  <MessageCircle className="h-8 w-8 text-white/40 mx-auto" />
                  <p className="text-white/40 text-sm font-medium">No history yet</p>
                  <Link href="/app" className="inline-flex min-h-11 items-center px-5 rounded-xl bg-brand/15 border border-brand/25 text-brand text-sm font-bold hover:bg-brand/25 transition-all">Start a session</Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Saved threads + coach sessions */}
                  {savedThreads.map((t) => {
                    const isCoach = t.type === 'coach';
                    const lastMsg = t.last_message;
                    const preview = lastMsg?.content || lastMsg?.text || null;
                    return (
                      <Link key={t.id} href="/app" className="block rounded-2xl border border-white/[0.08] p-4 space-y-2 hover:bg-white/[0.04] transition-all active:scale-[0.99]" style={{ background: 'rgba(255,255,255,0.03)' }}>
                        <div className="flex items-center gap-2">
                          <div className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${isCoach ? 'bg-brand/20' : 'bg-white/[0.07]'}`}>
                            {isCoach
                              ? <Sparkles className="h-3 w-3 text-brand" />
                              : <MessageCircle className="h-3 w-3 text-white/40" />
                            }
                          </div>
                          <span className={`text-[10px] font-black uppercase tracking-widest ${isCoach ? 'text-brand/70' : 'text-white/55'}`}>{isCoach ? 'Coach' : 'Thread'}</span>
                          <span className="text-white/40 text-[10px] ml-auto">{new Date(t.updated_at).toLocaleDateString()}</span>
                        </div>
                        <p className="text-white/75 text-sm font-semibold truncate">{t.name}</p>
                        {preview && <p className="text-white/60 text-xs truncate">{preview}</p>}
                        <p className="text-white/45 text-[11px]">{t.message_count} messages</p>
                      </Link>
                    );
                  })}
                  {/* Reply history (quick generations without a thread) */}
                  {history.length > 0 && (
                    <>
                      <p className="text-white/40 text-[10px] font-mono font-bold tracking-[0.3em] px-1 pt-2">QUICK REPLIES</p>
                      {history.map((item) => {
                        let parsedReplies: Array<{tone: string; text: string}> = [];
                        try { const r = item.generated_replies; parsedReplies = typeof r === 'string' ? JSON.parse(r) : Array.isArray(r) ? r : []; } catch { parsedReplies = []; }
                        return (
                          <div key={item.id} className="rounded-2xl border border-white/[0.08] p-4 space-y-2.5" style={{ background: 'rgba(255,255,255,0.03)' }}>
                            <p className="text-white/50 text-xs font-medium bg-white/[0.05] px-3 py-2 rounded-xl truncate">{item.their_message}</p>
                            <div className="space-y-1.5">
                              {parsedReplies.slice(0, 3).map((reply, idx) => (
                                <div key={idx} className="flex items-start gap-2">
                                  <span className="text-[10px] font-black text-brand/60 uppercase mt-0.5 shrink-0 w-10">{reply.tone}</span>
                                  <p className="text-white/70 text-xs leading-relaxed">{reply.text}</p>
                                </div>
                              ))}
                            </div>
                            <p className="text-white/45 text-[11px] font-mono">{new Date(item.created_at).toLocaleDateString()}</p>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Suggestion box */}
            <div className="rounded-2xl border border-white/[0.08] p-5 space-y-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <div>
                <p className="text-white/60 text-sm font-bold">Help shape what&apos;s next</p>
                <p className="text-white/50 text-xs mt-0.5">You&apos;re early — your input matters</p>
              </div>
              {suggestionSubmitted ? (
                <p className="text-emerald-400 text-sm font-medium">✓ Thanks! We read every suggestion.</p>
              ) : (
                <div className="flex gap-2">
                  <input value={suggestion} onChange={(e) => setSuggestion(e.target.value)} placeholder="What would make this better?" maxLength={500}
                    className="flex-1 min-w-0 h-12 px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.10] text-white placeholder-white/40 text-base md:text-sm focus:outline-none focus:border-brand/30 transition-all" />
                  <button onClick={handleSuggestionSubmit} disabled={suggestionSubmitting || !suggestion.trim()}
                    className="h-12 px-4 rounded-xl bg-brand/20 border border-brand/30 text-brand text-sm font-bold hover:bg-brand/30 transition-all active:scale-95 disabled:opacity-30 shrink-0 flex items-center justify-center">
                    {suggestionSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send'}
                  </button>
                </div>
              )}
            </div>

            {/* Privacy: what's kept, and a one-step way to clear it */}
            <div className="rounded-2xl border border-white/[0.08] p-5 space-y-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-brand" />
                <p className="text-cream text-sm font-bold">Your privacy</p>
              </div>
              <p className="text-sage text-sm leading-relaxed">
                Screenshots are sent to our AI provider for reading, but the images aren&apos;t saved in your chats. Saved chats can keep extracted text so Coach can pick up where you left off.
              </p>
              {!confirmDeleteChats ? (
                <button
                  onClick={() => setConfirmDeleteChats(true)}
                  disabled={savedThreads.length === 0}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.10] text-sm font-semibold text-sage transition-colors hover:text-cream disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" /> {savedThreads.length === 0 ? 'No saved chats' : `Delete all ${savedThreads.length} saved chat${savedThreads.length === 1 ? '' : 's'}`}
                </button>
              ) : (
                <div className="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3 space-y-3">
                  <p className="text-sm text-cream">Delete every saved chat? This can&apos;t be undone.</p>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmDeleteChats(false)} className="flex-1 min-h-11 rounded-xl border border-white/[0.10] text-sm font-bold text-sage hover:text-cream">Cancel</button>
                    <button onClick={handleDeleteAllChats} disabled={deletingChats} className="flex-1 min-h-11 rounded-xl bg-red-600/80 text-sm font-bold text-white hover:bg-red-600 disabled:opacity-50 flex items-center justify-center gap-2">
                      {deletingChats ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete all'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Delete account */}
            <div className="pt-2">
              {!showDeleteConfirm ? (
                <button onClick={() => setShowDeleteConfirm(true)} className="flex min-h-11 items-center justify-center gap-2 text-red-400/60 hover:text-red-400/90 text-xs transition-colors w-full">
                  <Trash2 className="h-3.5 w-3.5" /> Delete my account
                </button>
              ) : (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-red-400 font-bold text-sm">This cannot be undone</p>
                      <p className="text-white/40 text-xs mt-1">Permanently deletes your account and saved data. Cancel any subscription and close open checkouts before deleting your account.</p>
                    </div>
                  </div>
                  <div>
                    <label className="text-white/40 text-xs block mb-1.5">Type <span className="font-bold text-red-400">DELETE</span> to confirm</label>
                    <input value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)} placeholder="DELETE"
                      className="w-full h-12 px-3.5 rounded-xl bg-white/[0.06] border border-red-500/30 text-white placeholder-white/40 text-base md:text-sm focus:outline-none transition-all" />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmText(''); }}
                      className="flex-1 min-h-12 rounded-xl bg-white/[0.04] border border-white/[0.10] text-white/70 text-sm font-bold hover:bg-white/[0.08] transition-all">Cancel</button>
                    <button onClick={handleDeleteAccount} disabled={deleteConfirmText !== 'DELETE' || deleting}
                      className="flex-1 min-h-12 rounded-xl bg-red-600/80 text-white text-sm font-bold hover:bg-red-600 transition-all disabled:opacity-30 flex items-center justify-center gap-2">
                      {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete Forever'}
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}
      </div>
      {user && <AppNav />}
    </div>
  );
}
