'use client';

import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { Loader2, Zap, Copy, Check, ArrowRight } from 'lucide-react';
import { captureAttribution, getAnalyticsContext, track } from '@/lib/analytics';
import { validateMessage, validateQuickReplies, validatePreview } from '@/lib/quick-reply';
import { createReplyGenerationId, replyIdFor, deriveStyleSignals, sendReplyLearningEvent, recordLocalStyleSignal } from '@/lib/reply-learning';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import { LimitUpgradeCard } from '@/components/LimitUpgradeCard';
import { useToast } from '@/components/ui/use-toast';
import styles from './GuideInlineComposer.module.css';

type QuickReply = {
  tone: 'shorter' | 'spicier' | 'softer';
  text: string;
  generationId: string;
  replyId: string;
};

const replyLabels = { shorter: 'Keep it short', spicier: 'Another angle', softer: 'Keep it warm' };

export type GuideInlineComposerProps = {
  guideSlug: string;
  theirMessage: string;
  placement: 'inline_top' | 'inline_bottom';
};

export default function GuideInlineComposer({ guideSlug, theirMessage, placement }: GuideInlineComposerProps) {
  const source = `guide-${guideSlug}`;
  const [msg, setMsg] = useState(theirMessage);
  const [generating, setGenerating] = useState(false);
  const [replies, setReplies] = useState<QuickReply[]>([]);
  const [replyError, setReplyError] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const [copiedReply, setCopiedReply] = useState<string | null>(null);
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [freeResult, setFreeResult] = useState(false);
  const [nextFreeAt, setNextFreeAt] = useState<Date | null>(null);
  const [remainingTries, setRemainingTries] = useState<number | null>(null);
  const [composerStarted, setComposerStarted] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const generationInFlight = useRef(false);
  const copiedTexts = useRef<Record<string, string>>({});
  const { toast } = useToast();

  useEffect(() => {
    captureAttribution();
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }, [msg]);

  const handleFocus = () => {
    textareaRef.current?.select();
    if (!composerStarted) {
      setComposerStarted(true);
      track('composer_start', { source, placement, from: 'guide_inline' });
    }
  };

  const generateReply = async () => {
    if (generationInFlight.current) return;
    const validation = validateMessage(msg.trim());
    if (validation.error) {
      setReplyError(validation.error);
      textareaRef.current?.focus();
      return;
    }
    const text = validation.message;
    generationInFlight.current = true;
    setGenerating(true);
    setReplyError('');
    setLimitReached(false);
    setReplies([]);
    setCopiedReply(null);
    setEditingReply(null);
    setDrafts({});
    copiedTexts.current = {};

    track('composer_submit', { source, placement, via: 'guide_inline', length: text.length, context: 'crush' });

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 25_000);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, context: 'crush', analytics: getAnalyticsContext() }),
        signal: controller.signal,
      });
      const data = await response.json();

      if (!response.ok) {
        const isLimit = response.status === 429;
        setLimitReached(isLimit);
        if (isLimit) {
          track('free_limit_reached', { source, placement, from: 'guide_inline' });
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

      setReplies(validReplies);
      setFreeResult(data.isPro === false);

      if (data.isPro === false && data.usage) {
        setRemainingTries(data.usage.remaining);
        if (data.usage.nextFreeAt) setNextFreeAt(new Date(data.usage.nextFreeAt));
        if (data.usage.remaining === 0) {
          setLimitReached(true);
          track('free_limit_reached', { source, placement, from: 'at_limit_result' });
        }
      }

      track('reply_received', { source, placement, count: validReplies.length, from: 'guide_inline' });
      sendReplyLearningEvent({
        event: 'generated',
        generationId,
        replyId: generationId,
        context: 'crush',
        props: { source, placement, from: 'guide_inline', engine: 'fast', reply_count: validReplies.length },
      });

      requestAnimationFrame(() => {
        resultsRef.current?.focus({ preventScroll: true });
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (error) {
      const message = error instanceof Error && error.name === 'AbortError'
        ? 'That took too long. Try again.'
        : error instanceof Error ? error.message : 'Connection interrupted. Please try again.';
      setReplyError(message);
      track('reply_error', { source, placement, reason: message.slice(0, 120), from: 'guide_inline' });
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

      if (copiedTexts.current[reply.replyId] !== text) {
        const styleSignals = deriveStyleSignals(text);
        const edited = text !== reply.text.trim();
        recordLocalStyleSignal(styleSignals, reply.tone, edited ? 'edited' : 'copied');
        for (const event of ['selected', ...(edited ? ['edited' as const] : []), 'copied'] as const) {
          sendReplyLearningEvent({
            event,
            generationId: reply.generationId,
            replyId: reply.replyId,
            tone: reply.tone,
            context: 'crush',
            styleSignals,
            props: { source, placement, from: 'guide_inline' },
          });
        }
        copiedTexts.current[reply.replyId] = text;
      }
      track('reply_copied', { source, placement, tone: reply.tone, from: 'guide_inline' });
    } catch {
      toast({ title: 'Select and copy the reply', description: 'Your browser did not allow clipboard access.' });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      generateReply();
    }
  };

  return (
    <div className={styles.composer}>
      <div className={styles.header}>
        <h3 className={styles.heading}>Got a text like this?</h3>
        <p className={styles.subheading}>Paste it below and get {FREE_REPLY_LIMIT} kind replies free.</p>
      </div>

      <div className={styles.inputArea}>
        <textarea
          ref={textareaRef}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder="Paste what they said…"
          rows={2}
          maxLength={2000}
          disabled={generating}
          className={styles.textarea}
          aria-label="Their message"
        />

        <button
          onClick={generateReply}
          disabled={generating || !msg.trim()}
          className={styles.generateBtn}
        >
          {generating ? (
            <><Loader2 className={styles.spinner} /> Writing...</>
          ) : (
            <>Get my replies <Zap size={16} /></>
          )}
        </button>
      </div>

      <p className={styles.disclaimer}>
        {FREE_REPLY_LIMIT} free a day · No signup · You send it yourself
      </p>

      {remainingTries !== null && !limitReached && remainingTries > 0 && (
        <p className={styles.remaining}>{remainingTries} of {FREE_REPLY_LIMIT} free tries left today</p>
      )}

      {replyError && !limitReached && (
        <div role="alert" className={styles.error}>{replyError}</div>
      )}

      {limitReached && (
        <div className={styles.limitCard}>
          <LimitUpgradeCard nextFreeAt={nextFreeAt} source={source} />
        </div>
      )}

      {replies.length > 0 && (
        <section ref={resultsRef} tabIndex={-1} aria-label="Your reply options" className={styles.results}>
          <p className={styles.resultsLabel}>{freeResult ? 'Your free reply' : 'Your replies'}</p>
          <div className={styles.replyList}>
            {replies.map(reply => (
              <div key={reply.replyId} className={styles.replyCard}>
                <div className={styles.replyHeader}>
                  <span className={styles.replyTone}>{replyLabels[reply.tone]}</span>
                  <button
                    onClick={() => handleCopy(reply)}
                    disabled={!(drafts[reply.replyId] ?? reply.text).trim()}
                    className={styles.copyBtn}
                    aria-label={`Copy ${replyLabels[reply.tone].toLowerCase()} reply`}
                  >
                    {copiedReply === reply.replyId ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
                  </button>
                </div>
                {editingReply === reply.replyId ? (
                  <textarea
                    value={drafts[reply.replyId] ?? reply.text}
                    onChange={(e) => {
                      setDrafts(prev => ({ ...prev, [reply.replyId]: e.target.value }));
                      setCopiedReply(null);
                    }}
                    maxLength={1000}
                    rows={3}
                    className={styles.editTextarea}
                    aria-label={`Edit ${replyLabels[reply.tone].toLowerCase()} reply`}
                  />
                ) : (
                  <p className={styles.replyText}>{drafts[reply.replyId] ?? reply.text}</p>
                )}
                <button
                  onClick={() => setEditingReply(editingReply === reply.replyId ? null : reply.replyId)}
                  className={styles.editBtn}
                >
                  {editingReply === reply.replyId ? 'Done editing' : 'Make it sound like you'}
                </button>
              </div>
            ))}
          </div>
          <p className={styles.controlNote}>
            {copiedReply ? 'Copied. Edit it, then send it yourself.' : "You're in control. Copy, edit, and send it yourself."}
          </p>
          {freeResult && (
            <div className={styles.proPrompt}>
              <p className={styles.proText}>Want more ways to say it?</p>
              <Link
                href={`/pricing?plan=pass7&start=1&src=${source}`}
                onClick={() => track('upgrade_clicked', { source, placement, from: 'guide_inline_result', plan: 'pass7' })}
                className={styles.proLink}
              >
                Unlock all 3 · 7-Day Pass <ArrowRight size={14} />
              </Link>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
