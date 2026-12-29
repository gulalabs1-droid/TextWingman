'use client';

import { takeDraft } from '@/lib/studio-transfer';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Lock, ArrowRight, Loader2, Zap, Copy, Check, BookmarkPlus, Maximize2, X } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { captureAttribution, getAnalyticsContext, track } from '@/lib/analytics';
import {
  clearPendingOutcome,
  createReplyGenerationId,
  deriveStyleSignals,
  isOutcomeDue,
  readPendingOutcome,
  recordLocalStyleSignal,
  replyIdFor,
  savePendingOutcome,
  sendReplyLearningEvent,
  type PendingOutcome,
  type ReplyOutcome,
} from '@/lib/reply-learning';
import { SOCIAL_LINKS } from '@/lib/site';
import { useToast } from '@/components/ui/use-toast';
import { MAX_SCREENSHOT_BYTES, dataUrlBytes, validateMessage, validateScreenshot, validateScreenshotSource, validateQuickReplies, validatePreview } from '@/lib/quick-reply';
import { compressImage } from '@/lib/compress-image';
import { ScreenshotViewer } from '@/components/ScreenshotViewer';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import { LimitUpgradeCard } from '@/components/LimitUpgradeCard';
import homeStyles from '@/app/homepage.module.css';

function formatTimeUntil(date: Date | null): string | null {
  if (!date) return null;
  const ms = date.getTime() - Date.now();
  if (ms <= 0) return null;
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const minutes = Math.ceil((ms % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

// Pre-written so examples are instant and never use a visitor's free generations.
type ExampleReply = {
  label: string;
  text: string;
  replies: Record<'shorter' | 'spicier' | 'softer', string>;
};

// Texts featured in the latest videos — update this list when new videos go out
// so the page picks up where the video left off.
const videoExamples: ExampleReply[] = [
  { label: '"wyd"', text: 'wyd', replies: { shorter: 'just out, you up?', spicier: 'about to get into trouble, you in?', softer: 'nothing much. what are you up to?' } },
  { label: '"you free this weekend?"', text: 'you free this weekend?', replies: { shorter: 'might be, why?', spicier: "depends who's asking fr", softer: 'could be. what do you have in mind?' } },
  { label: 'Ex texts "how\'ve you been"', text: "it's been a while, how've you been", replies: { shorter: "hey, honestly good. you?", spicier: "wasn't expecting to hear from you, what's up?", softer: "hey, i've been good. hope you're doing well too" } },
];

const exampleChips: ExampleReply[] = [
  { label: 'She said "maybe"', text: "haha maybe, depends who's asking", replies: { shorter: 'me. coffee friday?', spicier: 'your favorite bad influence, obviously', softer: 'i had fun last time. wanna do it again?' } },
  { label: '"We need to talk"', text: 'we need to talk', replies: { shorter: "okay, what's on your mind?", spicier: 'sure, when works for you?', softer: "of course. i'm here, what's up?" } },
  { label: 'Dry "lol"', text: 'lol', replies: { shorter: 'fair enough', spicier: 'glad i got a laugh', softer: "haha i'll take it" } },
  { label: '"I\'m busy"', text: "i'm kinda busy this week tbh", replies: { shorter: 'all good, no rush', spicier: 'fair, go conquer your week', softer: 'no worries, hope your week goes smoothly' } },
];

const contextOptions = [
  { id: 'crush', label: 'Dating' },
  { id: 'friend', label: 'Friend' },
  { id: 'work', label: 'Work' },
  { id: 'family', label: 'Family' },
] as const;
type ReplyContext = typeof contextOptions[number]['id'];

type QuickReply = {
  tone: 'shorter' | 'spicier' | 'softer';
  text: string;
  generationId: string;
  replyId: string;
};

const replyLabels = { shorter: 'Keep it short', spicier: 'Another angle', softer: 'Keep it warm' };

function timeAgo(timestamp: number): string {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export default function QuickReplyComposer({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (embedded && window.location.hash === '#studio') {
      const draft = takeDraft();
      if (draft) setMsg(draft);
    }
  }, [embedded]);
  const [source, setSource] = useState(embedded ? 'web' : 'shorts');
  const [uploading, setUploading] = useState(false);
  // The screenshot the current text was read from, kept so the person can check it.
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [viewingScreenshot, setViewingScreenshot] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [replies, setReplies] = useState<QuickReply[]>([]);
  const [lastMessage, setLastMessage] = useState('');
  const [replyError, setReplyError] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const [copiedReply, setCopiedReply] = useState<string | null>(null);
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sentReply, setSentReply] = useState<string | null>(null);
  const [context, setContext] = useState<ReplyContext>('crush');
  const [isExample, setIsExample] = useState(false);
  const [returningOutcome, setReturningOutcome] = useState<PendingOutcome | null>(null);
  const [outcomeReply, setOutcomeReply] = useState<QuickReply | null>(null);
  const [outcomeAnswered, setOutcomeAnswered] = useState(false);
  const [showProOffer, setShowProOffer] = useState(false);
  const [freeResult, setFreeResult] = useState(false);
  const [locked, setLocked] = useState<Array<{ tone: keyof typeof replyLabels; opening: string | null }>>([]);
  const [goal,setGoal] = useState('');
  const [previewId,setPreviewId] = useState('');
  const [retrying,setRetrying] = useState(false);
  const [retryError,setRetryError] = useState(false);
  async function alternative() {
    if (retrying || !previewId || replies.length !== 1) return;
    setRetrying(true);
    try {
      const res = await fetch('/api/pass/replies',{method:'POST',headers:{'x-preview-alternative':previewId}});
      if (!res.ok) throw new Error();
      const [option] = validatePreview([(await res.json()).alternative]);
      const generationId = replies[0].generationId;
      setReplies(previous=>previous.length===1 && previous[0].generationId===generationId ?
        [...previous,{...option,generationId,replyId:replyIdFor(generationId,option.tone)}] : previous);
      setLocked(previous=>previous.filter(item=>item.tone!==option.tone));
      setRetryError(false);
    } catch { setRetryError(true); }
    finally { setRetrying(false); }
  }
  const [passDismissed, setPassDismissed] = useState(false);
  const [nextFreeAt, setNextFreeAt] = useState<Date | null>(null);
  const [remainingTries, setRemainingTries] = useState<number | null>(null);
  const copiedTexts = useRef<Record<string, string>>({});
  const generationInFlight = useRef(false);
  const resultsRef = useRef<HTMLElement>(null);
  const textPastedTracked = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputCardRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    captureAttribution();
    const url = new URL(window.location.href);
    const explicitSource = url.searchParams.get('utm_source') || url.searchParams.get('src');
    const referrer = document.referrer.toLowerCase();
    const referredPlatform = referrer.includes('tiktok')
      ? 'tiktok'
      : referrer.includes('youtube') || referrer.includes('youtu.be')
        ? 'youtube'
        : referrer.includes('instagram')
          ? 'instagram'
          : null;
    const channel = explicitSource || referredPlatform || (embedded ? 'web' : 'shorts');
    setSource(channel);
    track(embedded ? 'landing_view' : 'social_landing_view', { source: channel, referrerPlatform: referredPlatform || 'direct' });
    const pending = readPendingOutcome();
    if (isOutcomeDue(pending, Date.now())) setReturningOutcome(pending);
  }, [embedded]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 200) + 'px';
  }, [msg]);

  useEffect(() => {
    const caseId = new URL(window.location.href).searchParams.get('case');
    if (!caseId || !/^case-\d{2}$/.test(caseId)) return;
    let active = true;
    fetch(`/api/court/example?case=${encodeURIComponent(caseId)}`)
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!active || !data || typeof data.message !== 'string' || textareaRef.current?.value) return;
        setMsg(data.message);
        if (['crush', 'friend', 'work', 'family'].includes(data.context)) setContext(data.context as ReplyContext);
        track('culture_example_loaded', { case_id: caseId });
      }).catch(() => {});
    return () => { active = false; };
  }, []);

  const buildUtmParams = () => {
    const params: Record<string, string> = { src: source, mode: 'fast' };
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'video_id'].forEach(k => {
        const v = url.searchParams.get(k);
        if (v) params[k] = v;
      });
    }
    return params;
  };

  const savePendingThread = () => {
    const pending = JSON.stringify({
      savedAt: Date.now(),
      thread: [{ role: 'them', text: lastMessage, timestamp: Date.now() }],
      replies: replies.map(reply => ({ ...reply, text: drafts[reply.replyId] ?? reply.text })),
      selectedContext: context,
      lastGeneratedMessage: lastMessage,
    });
    try {
      sessionStorage.setItem('tw_pending_thread', pending);
      localStorage.setItem('tw_pending_thread', pending);
    } catch {}
  };

  const generateReply = async (text: string, via: string) => {
    if (generationInFlight.current) return;
    const validation = validateMessage(text);
    if (validation.error) {
      setReplyError(validation.error);
      textareaRef.current?.focus();
      return;
    }
    text = validation.message;
    if (freeResult && !isExample && replies.length) {
      setLimitReached(true);
      setReplyError('You\'ve used your free replies for now. Your first reply is still below.');
      track('free_limit_reached', { source, from: 'intro_preview' });
      return;
    }
    generationInFlight.current = true;
    setGenerating(true);
    setReplyError('');
    setLimitReached(false);
    setReplies([]);
    setCopiedReply(null);
    setEditingReply(null);
    setDrafts({});
    setSentReply(null);
    setOutcomeReply(null);
    setOutcomeAnswered(false);
    setShowProOffer(false);
    setIsExample(false);
    copiedTexts.current = {};
    track('composer_submit', { source, via, length: text.length, from: 'social_inline', context });
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, context, goal, analytics: getAnalyticsContext() }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        const isLimit = response.status === 429;
        setLimitReached(isLimit);
        if (isLimit) {
          track('free_limit_reached', { source, from: 'social_inline' });
          fetch('/api/usage')
            .then(res => res.ok ? res.json() : null)
            .then(usage => {
              if (usage?.nextFreeAt) setNextFreeAt(new Date(usage.nextFreeAt));
            })
            .catch(() => {});
        }
        throw new Error(data.message || data.error || 'Could not generate replies. Please try again.');
      }
      const generationId = createReplyGenerationId();
      const validReplies: QuickReply[] = (data.isPro === false ? validatePreview(data.replies) : validateQuickReplies(data.replies))
        .map(reply => ({ ...reply, generationId, replyId: replyIdFor(generationId, reply.tone) }));
      setLastMessage(text);
      setReplies(validReplies);
      setFreeResult(data.isPro === false);
      setPreviewId(data.previewId || '');
      setRetryError(false);
      setLocked(data.isPro === false ? data.locked ?? [] : []);
      // Update remaining tries and show limit card if user has hit their free limit (remaining = 0)
      if (data.isPro === false && data.usage) {
        setRemainingTries(data.usage.remaining);
        if (data.usage.nextFreeAt) setNextFreeAt(new Date(data.usage.nextFreeAt));
        if (data.usage.remaining === 0) {
          setLimitReached(true);
          track('free_limit_reached', { source, from: 'at_limit_result' });
        }
      }
      if (data.isPro === false) track('paywall_viewed', { source, trigger: 'intro_preview', count: validReplies.length });
      track('reply_displayed', { source, count: validReplies.length, from: 'social_inline' });
      sendReplyLearningEvent({
        event: 'generated',
        generationId,
        replyId: generationId,
        context,
        props: { source, from: embedded ? 'home_inline' : 'social_inline', via, engine: 'fast', reply_count: validReplies.length },
      });
      requestAnimationFrame(() => {
        resultsRef.current?.focus({ preventScroll: true });
        textareaRef.current?.blur();
        resultsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      });
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'That took too long. Your text is still here; try again.'
        : error instanceof Error ? error.message : 'Connection interrupted. Please try again.';
      setReplyError(message);
      track('reply_error', { source, reason: message.slice(0, 120), from: 'social_inline' });
    } finally {
      window.clearTimeout(timeout);
      generationInFlight.current = false;
      setGenerating(false);
    }
  };

  const handleCopy = async (reply: QuickReply) => {
    const text = (drafts[reply.replyId] ?? reply.text).trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReply(reply.replyId);
      setEditingReply(null);
      // Example replies are pre-written, so they must not count as real choices or outcomes.
      if (isExample) {
        track('example_reply_copied', { source, tone: reply.tone });
        return;
      }
      if (copiedTexts.current[reply.replyId] !== text) {
        const styleSignals = deriveStyleSignals(text);
        const edited = text !== reply.text.trim();
        recordLocalStyleSignal(styleSignals, reply.tone, edited ? 'edited' : 'copied');
        for (const event of ['selected', ...(edited ? ['edited' as const] : []), 'copied'] as const) {
          sendReplyLearningEvent({ event, generationId: reply.generationId, replyId: reply.replyId, tone: reply.tone, context, styleSignals, props: { source, from: embedded ? 'home_inline' : 'social_inline' } });
        }
        copiedTexts.current[reply.replyId] = text;
      }
      savePendingOutcome({ generationId: reply.generationId, replyId: reply.replyId, tone: reply.tone, context, theirMessagePreview: '' });
      setOutcomeReply(reply);
    } catch {
      toast({ title: 'Select and copy the reply', description: 'Your browser did not allow clipboard access.' });
    }
  };

  const handleSent = (reply: QuickReply) => {
    if (sentReply === reply.replyId || !copiedTexts.current[reply.replyId]) return;
    setSentReply(reply.replyId);
    sendReplyLearningEvent({ event: 'sent_confirmed', generationId: reply.generationId, replyId: reply.replyId, tone: reply.tone, context, styleSignals: deriveStyleSignals(copiedTexts.current[reply.replyId]), props: { source, from: embedded ? 'home_inline' : 'social_inline', self_reported: true } });
  };

  const reportOutcome = (
    target: Pick<PendingOutcome, 'generationId' | 'replyId' | 'tone'> & { copiedAt?: number; context?: string },
    outcome: ReplyOutcome,
    asked: 'after_copy' | 'return_visit',
  ) => {
    sendReplyLearningEvent({
      event: 'outcome_reported',
      generationId: target.generationId,
      replyId: target.replyId,
      tone: target.tone,
      context: target.context || context,
      outcome,
      props: {
        source,
        from: embedded ? 'home_inline' : 'social_inline',
        asked,
        ...(target.copiedAt ? { hours_since_copy: Math.round((Date.now() - target.copiedAt) / 360_000) / 10 } : {}),
      },
    });
    clearPendingOutcome();
    if (asked === 'return_visit') setReturningOutcome(null);
    else setOutcomeAnswered(true);
    if (outcome === 'got_reply') setShowProOffer(true);
    if (outcome !== 'not_reported') {
      toast({
        title: outcome === 'got_reply' ? 'Nice. Logged as a win.' : 'Logged. Thanks for telling us.',
        description: 'This helps us learn which replies actually work.',
      });
    }
  };

  const handlePasteSubmit = () => {
    const text = msg.trim();
    if (!text) {
      textareaRef.current?.focus();
      inputCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    void generateReply(text, 'paste');
  };

  const showExample = (example: ExampleReply, mode: 'chip' | 'instant_demo' | 'video_chip') => {
    if (generationInFlight.current) return;
    track('example_clicked', { source, label: example.label, mode, static: true });
    const generationId = `example_${example.label.slice(0, 24).replace(/\W+/g, '_').toLowerCase()}`;
    setMsg('');
    setScreenshot(null);
    setReplyError('');
    setLimitReached(false);
    setCopiedReply(null);
    setEditingReply(null);
    setDrafts({});
    setSentReply(null);
    setOutcomeReply(null);
    setOutcomeAnswered(false);
    setShowProOffer(false);
    if (mode !== 'instant_demo') setContext('crush');
    setIsExample(true);
    setLastMessage(example.text);
    setReplies((['shorter', 'spicier', 'softer'] as const).map(tone => ({ tone, text: example.replies[tone], generationId, replyId: replyIdFor(generationId, tone) })));
    requestAnimationFrame(() => {
      resultsRef.current?.focus({ preventScroll: true });
      resultsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  };

  const tryOwnText = () => {
    setScreenshot(null);
    setReplies([]);
    setIsExample(false);
    requestAnimationFrame(() => {
      inputCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      textareaRef.current?.focus();
    });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validationError = validateScreenshotSource(file);
    if (validationError) {
      setReplyError(validationError);
      return;
    }
    setReplyError('');
    setUploading(true);
    track('screenshot_selected', { source, size: file.size });
    try {
      // Phone screenshots are often larger than the request limit, so downsize
      // first. If the browser cannot do that, send the original when it fits.
      const dataUrl = await compressImage(file).catch(() => {
        if (validateScreenshot(file)) return '';
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
      });
      if (!dataUrl || dataUrlBytes(dataUrl) > MAX_SCREENSHOT_BYTES) {
        track('screenshot_upload_failed', { source, reason: 'too_large' });
        setUploading(false);
        setReplyError('That screenshot is too large to read. Crop it to the conversation, or paste the message.');
        return;
      }
      setScreenshot(dataUrl);
      const res = await fetch('/api/extract-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl, analytics: getAnalyticsContext() }),
      });
      const data = await res.json();
      const extracted: string | null = data?.extracted_text || data?.full_conversation || data?.last_received || null;
      if (!res.ok || !extracted) {
        track('screenshot_upload_failed', {
          source,
          reason: !res.ok ? `http_${res.status}` : 'no_text_found',
        });
        setUploading(false);
        setScreenshot(null);
        toast({
          title: 'Could not read that screenshot',
          description: data?.error || 'Try a clearer crop or paste the text instead.',
          variant: 'destructive',
        });
        return;
      }
      track('screenshot_upload_succeeded', { source, textLength: extracted.length });
      setMsg(extracted);
      setUploading(false);
      void generateReply(extracted, 'upload');
    } catch {
      track('screenshot_upload_failed', { source, reason: 'network_or_reader_error' });
      setUploading(false);
      setScreenshot(null);
      toast({
        title: 'Upload failed',
        description: 'Try again or paste the text instead.',
        variant: 'destructive',
      });
    }
  };

  const hasFilled = msg.trim().length > 0;
  const stickyLabel = generating ? 'Writing your replies...' : hasFilled ? 'Get my reply' : 'Paste or upload to start';
  const Content = embedded ? 'div' : 'main';

  return (
    <div className={embedded ? 'text-white' : 'min-h-screen bg-ink text-white'}>
      {viewingScreenshot && screenshot && (
        <ScreenshotViewer images={[screenshot]} index={0} onIndexChange={() => {}} onClose={() => setViewingScreenshot(false)} />
      )}
      {/* Minimal top bar */}
      {!embedded && <header className="container mx-auto px-4 py-4 flex items-center justify-between">
        <Logo size="sm" showText={true} className="cursor-pointer opacity-70" />
        <Link
          href="/login?mode=signin"
          onClick={() => track('sign_in_started', { source, from: 'tiktok_nav' })}
          className="inline-flex min-h-11 items-center px-2 text-white/65 hover:text-white text-sm font-semibold transition-colors"
        >
          Sign in
        </Link>
      </header>}

      <Content className={embedded ? 'mx-auto max-w-xl' : 'container mx-auto px-4 pb-28 max-w-lg'}>
        {/* Hero — tight, above the fold */}
        {!embedded && <div className="text-center space-y-2.5 mb-5">
          <h1 className="text-[26px] sm:text-3xl font-black tracking-tight leading-[1.15]">
            Paste the text they sent.
            <span className="block text-brand">
              Get a free reply you can make yours.
            </span>
          </h1>
          <p className="text-sm text-white/50">
            Short, playful or warm. Choose what you would actually send.
          </p>
          <p className="text-xs font-semibold text-white/75">Free to try. No account or card needed.</p>
        </div>}

        {returningOutcome && (
          <section aria-labelledby="returning-outcome-title" className="mb-4 rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.07] p-4">
            <h2 id="returning-outcome-title" className="text-sm font-bold text-white">Did they reply?</h2>
            <p className="mt-1 text-xs leading-relaxed text-white/60">
              {timeAgo(returningOutcome.copiedAt)} you copied a reply{returningOutcome.theirMessagePreview ? <> to &ldquo;{returningOutcome.theirMessagePreview}&rdquo;</> : null}. One tap helps us learn what works.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => reportOutcome(returningOutcome, 'got_reply', 'return_visit')} className="min-h-11 rounded-xl border border-emerald-300/30 bg-emerald-400/15 px-4 text-xs font-bold text-emerald-100 hover:bg-emerald-400/25">Yes, they replied</button>
              <button onClick={() => reportOutcome(returningOutcome, 'no_reply', 'return_visit')} className="min-h-11 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-bold text-white/70 hover:bg-white/10">No reply</button>
              <button onClick={() => reportOutcome(returningOutcome, 'not_reported', 'return_visit')} className="min-h-11 px-3 text-xs font-semibold text-white/45 hover:text-white/70">Skip</button>
            </div>
          </section>
        )}

        {/* Input card — ABOVE FOLD on mobile */}
        <div ref={inputCardRef} className={`rounded-3xl bg-white/[0.04] border border-white/[0.08] p-4 sm:p-5 backdrop-blur-sm mb-5 ${embedded ? homeStyles.composerInput : ''}`}>
          <fieldset className="mb-3">
            <legend className="mb-2 text-sm font-semibold text-white/80">Who sent it?</legend>
            <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-1.5 rounded-2xl border border-white/[0.08] bg-black/30 p-1">
              {contextOptions.map(option => (
                <label key={option.id} className={`flex min-h-10 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/60 ${context === option.id ? 'bg-brand/25 text-white' : 'text-white/55 hover:text-white/80'} ${embedded ? context === option.id ? homeStyles.composerChoiceActive : homeStyles.composerChoice : ''}`}>
                  <input type="radio" name={embedded ? 'home-context' : 'social-context'} value={option.id} checked={context === option.id} onChange={() => { setContext(option.id); setGoal(''); track('context_selected', { source, context: option.id }); }} disabled={generating || uploading} className="sr-only" />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <label htmlFor={embedded ? 'home-message' : 'social-message'} className="text-sm font-semibold text-white/80">What did they say?</label>
            {!hasFilled && !screenshot && replies.length === 0 && (
              <button
                type="button"
                disabled={generating || uploading}
                onClick={() => {
                  const demo = context === 'family'
                    ? { label: 'Family check-in', text: 'Did I do something wrong? You never call anymore.', replies: {
                      shorter: 'No, Dad. Can I call now?', spicier: 'Still making those pancakes? I miss our Sundays.',
                      softer: "You didn't do anything wrong. I'm sorry I've been quiet." } }
                    : context === 'work'
                    ? { label: 'Work deadline', text: 'Could you get this done by noon?', replies: {
                      shorter: "I'll check my schedule and get back to you.",
                      spicier: 'Which part do you need first?',
                      softer: 'I can send a draft by noon if that helps.' } }
                    : context === 'friend'
                      ? { label: 'Friend check-in', text: 'Today was a lot.', replies: {
                        shorter: "I'm here.", spicier: 'Want to talk or want a distraction?',
                        softer: 'That sounds rough. Want me to call?' } }
                      : exampleChips[0];
                  showExample(demo, 'instant_demo');
                }}
                className="min-h-10 text-xs font-semibold text-brand-soft underline-offset-4 hover:underline disabled:opacity-50"
              >
                See an example
              </button>
            )}
          </div>
          <textarea
            id={embedded ? 'home-message' : 'social-message'}
            ref={textareaRef}
            value={msg}
            onChange={(e) => {
              setMsg(e.target.value);
              if (e.target.value.trim().length > 0 && !textPastedTracked.current) {
                textPastedTracked.current = true;
                track('message_input_started', { source, length: e.target.value.length });
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                handlePasteSubmit();
              }
            }}
            placeholder='Paste what they said…'
            rows={2}
            maxLength={6000}
            aria-label="Their message or conversation"
            aria-describedby={embedded ? undefined : 'message-privacy'}
            disabled={generating || uploading}
            className={`w-full min-h-[88px] max-h-[200px] p-3.5 rounded-2xl bg-black/40 border border-white/[0.08] text-white placeholder-white/40 resize-none focus:outline-none focus:border-brand/60 focus:ring-4 focus:ring-brand/10 transition-colors text-base leading-relaxed disabled:opacity-70 ${embedded ? homeStyles.composerTextarea : ''}`}
          />
          {screenshot && (
            <div className="mt-2 flex items-center gap-3 rounded-2xl border border-white/[0.10] bg-black/30 p-2">
              <button
                type="button"
                onClick={() => { setViewingScreenshot(true); track('screenshot_preview_opened', { source }); }}
                aria-label="View your screenshot full size"
                className="group relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-white/[0.12]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                <img src={screenshot} alt="" className="h-full w-full object-cover object-top" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                  <Maximize2 className="h-4 w-4" />
                </span>
              </button>
              <button type="button" onClick={() => { setViewingScreenshot(true); track('screenshot_preview_opened', { source }); }} className="min-h-11 flex-1 text-left">
                <span className="block text-sm font-semibold text-white/90">{uploading ? 'Reading your screenshot…' : 'Read from your screenshot'}</span>
                <span className="block text-xs text-white/55">Tap to view it full size</span>
              </button>
              <button
                type="button"
                onClick={() => setScreenshot(null)}
                aria-label="Remove screenshot preview"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/55 hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {(context === 'family' || context === 'friend' || context === 'crush') && <fieldset className="my-3" disabled={generating || uploading}>
            <legend className="text-sm font-semibold">What do you want to happen? <span className="text-white/60">(optional)</span></legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {([['reconnect','Reconnect'],['distance','Keep distance'],['time','Buy time']] as const).map(([id,label])=>
                <button key={id} type="button" aria-pressed={goal===id} onClick={()=>setGoal(goal===id?'':id)}
                  className="min-h-11 rounded-full border border-white/20 px-3 text-sm aria-pressed:bg-[#d0a7ff] aria-pressed:text-black">{label}</button>)}
            </div>
          </fieldset>}
          <details className="mt-2 text-xs leading-relaxed text-white/70">
            <summary className="cursor-pointer py-2">What gets saved?</summary>
            OpenAI processes your text. Signed-in history includes messages and drafts. Learning records actions, IDs, tone, context and style stats, not the conversation itself. The latest preview drafts stay encrypted in this browser for up to 24 hours. <Link href="/privacy" className="underline">Privacy</Link>
          </details>
          {!embedded && <p id="message-privacy" className="mt-2 text-xs text-white/50">
            Remove names and numbers. Your message is sent to OpenAI to generate replies.{' '}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-white/80">Privacy</Link>
          </p>}

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              ref={fileInputRef}
              type="file"
              aria-label="Upload a conversation screenshot"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              onClick={handlePasteSubmit}
              disabled={generating || uploading}
              className={`h-[52px] rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 ${embedded ? `bg-white/[0.05] border border-white/[0.10] hover:bg-white/[0.10] text-white/80 font-semibold text-sm ${homeStyles.composerGenerate}` : 'bg-brand text-brand-ink text-[15px] font-black shadow-xl shadow-brand/30 ring-1 ring-white/10 hover:bg-brand-soft'}`}
            >
              {generating ? <><Loader2 className="h-4 w-4 animate-spin" /> Writing your replies...</> : <>Get my reply <Zap className="h-4 w-4" /></>}
            </button>
            <button
              onClick={() => {
                track('screenshot_upload_clicked', { source });
                fileInputRef.current?.click();
              }}
              disabled={uploading || generating}
              className={`h-[52px] rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 ${embedded ? `bg-brand hover:bg-brand-soft text-brand-ink font-black text-[15px] shadow-xl shadow-brand/30 ring-1 ring-white/10 ${homeStyles.composerUpload}` : 'border border-white/10 bg-white/[0.05] text-sm font-semibold text-white/80 hover:bg-white/[0.10]'}`}
            >
              {uploading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Reading…</>
              ) : (
                <><Camera className="h-4 w-4" /> Upload a screenshot</>
              )}
            </button>
          </div>

          <p className="mt-2.5 text-[11px] text-white/60 text-center">
            No account or card to try · {FREE_REPLY_LIMIT} free tries a day · Unlock all 3 with Pro
          </p>

          {/* Remaining free tries indicator */}
          {remainingTries !== null && !limitReached && (
            <p className="mt-2 text-center text-[11px] text-white/50">
              {remainingTries} of {FREE_REPLY_LIMIT} free {remainingTries === 1 ? 'try' : 'tries'} left today
            </p>
          )}
          {remainingTries === 0 && !limitReached && (
            <p className="mt-2 text-center text-[11px] text-white/50">
              Next free try {formatTimeUntil(nextFreeAt) ? `in ${formatTimeUntil(nextFreeAt)}` : 'within 24 hours'}
            </p>
          )}

          {limitReached ? (
            <div className="mt-3">
              <LimitUpgradeCard nextFreeAt={nextFreeAt} source={source} />
            </div>
          ) : replyError ? (
            <div role="alert" className="mt-3 rounded-xl border border-red-300/20 bg-red-300/5 p-3 text-sm text-red-100">
              <p>{replyError}</p>
            </div>
          ) : null}

          {replies.length === 0 && !generating && (
          <button
            onClick={() => showExample(exampleChips[0], 'instant_demo')}
            aria-label="See three example replies"
            className={`mt-3 w-full rounded-2xl border border-brand/20 bg-brand/[0.06] p-3 text-left text-[12px] text-brand/80 transition-colors hover:border-brand/35 hover:bg-brand/[0.10] ${embedded ? homeStyles.composerExample : ''}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-[0.14em] text-brand/70">Example, before you try</p>
                <p className="text-white/70">Them: &quot;{exampleChips[0].text}&quot;</p>
                <p className="truncate text-red-200/70">Don&apos;t send: &quot;so... maybe?&quot;</p>
                <p className="font-bold text-emerald-200/90">Try: &quot;{exampleChips[0].replies.shorter}&quot;</p>
              </div>
              <ArrowRight className="mt-6 h-4 w-4 shrink-0 text-brand-soft" />
            </div>
            <p className="mt-2 text-[11px] font-black text-brand-soft">See all 3 example replies (doesn&apos;t count toward your free uses)</p>
          </button>
          )}
        </div>

        {generating && <p role="status" className="mb-4 text-center text-sm text-white/65">Reading the context and drafting your reply.</p>}

        {replies.length > 0 && (
          <section ref={resultsRef} tabIndex={-1} aria-label={isExample ? 'Example reply options' : 'Your reply options'} className="mb-6 scroll-mt-24 outline-none">
            {isExample ? (
              <>
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-brand-soft">Example</p>
                <h2 className="text-xl font-bold">They said &ldquo;{lastMessage}&rdquo;</h2>
                <p className="mb-2 mt-1 text-xs text-white/75">Pre-written example. No free uses spent.</p>
                <button type="button" onClick={tryOwnText} className="mb-3 min-h-11 rounded-xl bg-brand px-4 font-bold text-brand-ink">Try my own text</button>
              </>
            ) : (
              <>
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-emerald-300">{freeResult ? 'Your free reply is ready' : 'Your replies are ready'}</p>
                <h2 className="mb-3 text-xl font-bold">{freeResult ? 'Make it yours.' : 'Which one sounds like you?'}</h2>
              </>
            )}
            <div className="space-y-2">
              {replies.map(reply => (
                <div key={reply.replyId} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <p className="text-xs font-bold text-white/50">{replyLabels[reply.tone]}</p>
                    <button onClick={() => void handleCopy(reply)} disabled={!(drafts[reply.replyId] ?? reply.text).trim()} aria-label={`Copy ${replyLabels[reply.tone].toLowerCase()} reply`} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-40">
                      {copiedReply === reply.replyId ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy</>}
                    </button>
                  </div>
                  {editingReply === reply.replyId ? (
                    <textarea aria-label={`Edit ${replyLabels[reply.tone].toLowerCase()} reply`} value={drafts[reply.replyId] ?? reply.text} onChange={event => { setDrafts(previous => ({ ...previous, [reply.replyId]: event.target.value })); setCopiedReply(null); }} maxLength={1000} rows={3} className="w-full rounded-xl border border-brand/40 bg-black/30 p-3 text-base leading-relaxed text-white focus:outline-none focus:ring-2 focus:ring-brand/40" />
                  ) : <p className="select-text break-words text-base leading-relaxed text-white">{drafts[reply.replyId] ?? reply.text}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button onClick={() => setEditingReply(editingReply === reply.replyId ? null : reply.replyId)} className={`min-h-11 text-xs font-semibold text-brand-soft hover:text-white ${embedded ? homeStyles.composerEdit : ''}`}>{editingReply === reply.replyId ? 'Done editing' : 'Make it sound like you'}</button>
                    {!isExample && copiedReply === reply.replyId && <button onClick={() => handleSent(reply)} disabled={sentReply === reply.replyId} className="min-h-10 text-xs font-semibold text-emerald-200 disabled:opacity-60">{sentReply === reply.replyId ? 'Marked as sent by you' : 'I sent this (optional)'}</button>}
                  </div>
                  {freeResult && !isExample && previewId && replies.length===1 && <>
                    <button type="button" onClick={alternative} disabled={retrying} className="min-h-11 text-sm font-bold text-[#d0a7ff] underline">{retrying ? 'Opening…' : reply.tone==='softer' ? 'Try a gentler, shorter version free' : 'Try again, warmer · Free'}</button>
                    {retryError && <p role="status">Couldn&apos;t open this preview. Keep this browser open and allow cookies.</p>}
                  </>}
                  {freeResult && reply === replies[replies.length - 1] && !isExample && !passDismissed && !showProOffer && (
                    <aside className="mt-2 rounded-xl border border-brand/30 bg-brand/10 px-3 pt-3 text-sm text-white">
                      <p className="font-bold">Want another way to say it?</p>
                      <div className="my-2 grid gap-2 text-xs text-white/80 sm:grid-cols-2">
                        {locked.map(({ tone, opening }) => (
                          <span key={tone} className="flex items-center gap-2 rounded-lg border border-white/15 px-2 py-2">
                            <Lock aria-hidden="true" className="h-3 w-3" /><span>{replyLabels[tone]}{opening && <span className="mt-1 block text-sm text-white">{opening}</span>}</span>
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 text-xs text-white/80">{previewId ? 'Unlock all three original replies in this browser within 24 hours.' : 'Get three options on new texts.'} 7 days of Pro from payment. No renewal.</p>
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <Link className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#d0a7ff] px-4 font-bold text-[#200932] hover:bg-[#ebd6ff]" href="/pricing?plan=pass7" onClick={() => track('upgrade_clicked', { source, from: copiedReply ? 'after_copy' : 'intro_preview', plan: 'pass7', count: replies.length })}>Get 7-Day Pass · $4.99</Link>
                        <button type="button" className="min-h-11 text-white/80" onClick={() => setPassDismissed(true)}>Not now</button>
                      </div>
                    </aside>
                  )}
                </div>
              ))}
            </div>
            <p role="status" className="mt-2 text-xs text-white/45">{copiedReply ? 'Copied. Edit it if you want, then send it in your chat.' : 'You are in control. Copy a reply, edit it, and send it yourself.'}</p>
            {isExample && (
              <button onClick={tryOwnText} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-bold text-brand-ink hover:bg-brand-soft">
                Now try it with your text <ArrowRight className="h-4 w-4" />
              </button>
            )}
            {!isExample && (!freeResult || passDismissed) && <div className={`mt-4 rounded-2xl border border-brand/25 bg-brand/10 p-4 ${embedded ? homeStyles.composerSave : ''}`}>
              <h3 className="font-bold">Save this conversation for free.</h3>
              <p className="mb-3 mt-1 text-xs leading-relaxed text-white/55">Keep your thread with a free account. Saving does not reset your free uses.</p>
              <Link href={`/login?mode=signup&redirect=${encodeURIComponent('/app?restore=1')}`} onClick={() => { savePendingThread(); track('signup_cta_click', { source, from: 'social_inline_result', handoff: 'restore_thread' }); }} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand font-bold text-brand-ink hover:bg-brand-soft ${embedded ? homeStyles.composerSaveButton : ''}`}>
                <BookmarkPlus className="h-4 w-4" /> Save this conversation free
              </Link>
              <button onClick={() => { savePendingThread(); const params = new URLSearchParams({ ...buildUtmParams(), restore: '1' }); router.push(`/app?${params.toString()}`); }} className="mt-3 w-full text-xs font-semibold text-white/50 hover:text-white">Continue in the full coach</button>
              <p className="mt-2 text-center text-[11px] text-white/35">Free account. No card.</p>
            </div>}
            {!isExample && outcomeReply && (
              <div className="mt-3 rounded-2xl border border-emerald-300/20 bg-emerald-400/[0.07] p-4" aria-live="polite">
                {outcomeAnswered ? (
                  <p className="text-xs font-semibold text-emerald-100">Thanks. That helps us learn which replies work.</p>
                ) : (
                  <>
                    <h3 className="text-sm font-bold text-white">Did they reply?</h3>
                    <p className="mt-1 text-xs leading-relaxed text-white/60">Already sent it and heard back? Tell us now. Not yet? We&apos;ll ask next time you&apos;re here.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={() => reportOutcome(outcomeReply, 'got_reply', 'after_copy')} className="min-h-11 rounded-xl border border-emerald-300/30 bg-emerald-400/15 px-4 text-xs font-bold text-emerald-100 hover:bg-emerald-400/25">Yes, they replied</button>
                      <button onClick={() => reportOutcome(outcomeReply, 'no_reply', 'after_copy')} className="min-h-11 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-bold text-white/70 hover:bg-white/10">No reply</button>
                    </div>
                  </>
                )}
              </div>
            )}
            {!isExample && freeResult && !passDismissed && showProOffer && (
              <div className="mt-3 rounded-2xl border border-brand/30 bg-brand/10 p-4">
                <h3 className="text-sm font-bold text-white">They replied. Keep the streak going.</h3>
                <p className="mt-1 text-xs leading-relaxed text-white/60">Pro gives unlimited replies and Deep Analysis for uploaded conversations.</p>
                <Link
                  href="/pricing?plan=pass7"
                  onClick={() => track('upgrade_clicked', { source, from: 'outcome_win' })}
                  className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand font-bold text-brand-ink hover:bg-brand-soft"
                >
                  7-Day Pass · $4.99 once · 7 days <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </section>
        )}

        {/* Keep discovery content after the result so it never interrupts the reply flow. */}
        <div className="mb-6">
          <p className="text-[10px] font-bold text-white/30 uppercase tracking-[0.16em] mb-2 px-1">{embedded ? 'From our videos' : 'From the videos'}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {videoExamples.map(ex => (
              <button
                key={ex.label}
                onClick={() => showExample(ex, 'video_chip')}
                disabled={generating || uploading}
                className="rounded-2xl border border-brand/15 bg-brand/[0.04] px-3 py-2.5 text-left transition-all hover:border-brand/35 hover:bg-brand/[0.08] active:scale-[0.97] disabled:opacity-50"
              >
                <span className="block text-[13px] font-bold text-white/80">{ex.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Example chips — tap to prefill */}
        <div className="mb-6">
          <p className="text-[10px] font-bold text-white/30 uppercase tracking-[0.16em] mb-2 px-1">Try an example</p>
          <div className="grid grid-cols-2 gap-2">
            {exampleChips.map((ex) => (
              <button
                key={ex.label}
                onClick={() => showExample(ex, 'chip')}
                disabled={generating || uploading}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-left transition-all hover:border-brand/30 hover:bg-white/[0.06] active:scale-[0.97] disabled:opacity-50"
              >
                <span className="block text-[13px] font-bold text-white/80">{ex.label}</span>
              </button>
            ))}
          </div>
        </div>

        {!embedded && <Link
          href="/court?case=case-07#docket-heading"
          onClick={() => track('culture_link_clicked', { source, from: 'social_landing', case_id: 'case-07' })}
          className="mb-6 inline-flex min-h-10 items-center gap-1.5 px-1 text-xs font-semibold text-brand/90 hover:text-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-200"
        >
          Visit Wingman Court <ArrowRight className="h-3.5 w-3.5" />
        </Link>}

        {/* Why this works — compact */}
        {!embedded && <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4 mb-6">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-brand/70 mb-2">
            Why this beats random rizz lines
          </div>
          <div className="grid gap-2 text-[13px]">
            <div className="flex items-start gap-2">
              <span className="text-red-400 text-[11px] font-bold mt-0.5">✗</span>
              <span className="text-white/50">Generic pickup lines that ignore the actual conversation.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-emerald-400 text-[11px] font-bold mt-0.5">✓</span>
              <span className="text-white/75">Uses the text you paste to suggest a reply. You choose, edit, and send.</span>
            </div>
          </div>
        </div>}

        {/* Platform tags */}
        {!embedded && <div className="flex flex-wrap justify-center gap-2 mb-8">
          {['Hinge', 'Tinder', 'Bumble', 'Instagram', 'iMessage'].map((p) => (
            <span
              key={p}
              className="text-[11px] px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.06] text-white/35"
            >
              {p}
            </span>
          ))}
        </div>}

        {/* Social links — pushed below the fold */}
        {!embedded && <div className="text-center pt-4 border-t border-white/[0.05]">
          <p className="text-[10px] text-white/20 mb-2">Follow for more</p>
          <div className="flex items-center justify-center gap-4">
            <a
              href={SOCIAL_LINKS.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('social_outbound_click', { source, platform: 'tiktok' })}
              className="text-[11px] text-white/30 hover:text-white/70 transition-colors"
            >
              TikTok
            </a>
            <a
              href={SOCIAL_LINKS.youtube}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('social_outbound_click', { source, platform: 'youtube' })}
              className="text-[11px] text-white/30 hover:text-white/70 transition-colors"
            >
              YouTube
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('social_outbound_click', { source, platform: 'instagram' })}
              className="text-[11px] text-white/30 hover:text-white/70 transition-colors"
            >
              Instagram
            </a>
          </div>
        </div>}
      </Content>

      {/* Sticky mobile CTA — text changes based on textarea state */}
      {!embedded && replies.length === 0 && <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-auto bg-gradient-to-t from-ink via-ink/95 to-transparent">
          <div className="max-w-lg mx-auto">
            <button
              onClick={() => {
                if (hasFilled) {
                  handlePasteSubmit();
                } else {
                  inputCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  textareaRef.current?.focus();
                }
              }}
              disabled={generating || uploading}
              className="w-full h-12 text-[15px] font-black rounded-2xl bg-brand hover:bg-brand-soft text-brand-ink shadow-2xl shadow-brand/30 transition-all active:scale-[0.98] disabled:opacity-60"
            >
              {stickyLabel}
            </button>
          </div>
        </div>
      </div>}
    </div>
  );
}
