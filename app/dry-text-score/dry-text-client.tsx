'use client';

import { stageDraft } from '@/lib/studio-transfer';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Droplets, Loader2, Plus, Trash2, Zap } from 'lucide-react';
import MarketingShell from '@/components/MarketingShell';
import ScoreCard from '@/components/ScoreCard';
import { sampleDryThreads, type DryTextResult } from '@/lib/viral-tools';
import { track } from '@/lib/analytics';
import styles from '@/app/info.module.css';

type Message = { role: 'them' | 'you'; text: string };

export default function DryTextClient() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'them', text: '' },
    { role: 'you', text: '' },
  ]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DryTextResult | null>(null);
  const [error, setError] = useState('');

  const updateMessage = (index: number, field: 'role' | 'text', value: string) => {
    setMessages(prev => prev.map((msg, i) =>
      i === index ? { ...msg, [field]: value } : msg
    ));
  };

  const addMessage = () => {
    if (messages.length < 6) {
      setMessages(prev => [...prev, { role: prev[prev.length - 1]?.role === 'them' ? 'you' : 'them', text: '' }]);
    }
  };

  const removeMessage = (index: number) => {
    if (messages.length > 2) {
      setMessages(prev => prev.filter((_, i) => i !== index));
    }
  };

  const loadSample = (sample: typeof sampleDryThreads[0]) => {
    setMessages(sample.messages);
    setResult(null);
    setError('');
    track('dry_text_sample_loaded', { label: sample.label });
  };

  const analyze = async () => {
    const validMessages = messages.filter(m => m.text.trim());
    if (validMessages.length < 2) {
      setError('Add at least 2 messages to analyze');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    track('dry_text_analyze_started', { messageCount: validMessages.length });

    try {
      const res = await fetch('/api/dry-text-score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: validMessages }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze');
      }

      setResult(data);
      track('dry_text_result_shown', { score: data.score, verdict: data.verdict });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      track('dry_text_error', { error: err instanceof Error ? err.message : 'unknown' });
    } finally {
      setLoading(false);
    }
  };

  const threadForCard = messages.filter(m => m.text.trim());
  const transfer = () => stageDraft(threadForCard.map(m => (m.role === 'them' ? 'Them: ' : 'Me: ') + m.text).join('\n'));

  return (
    <MarketingShell hasMobileCta>
      <main className={styles.main} id="page-content">
        <div className={`${styles.content} ${styles.narrow} ${styles.withMobileCta}`}>
          <section className={styles.hero}>
            <p className={styles.eyebrow}>FREE TOOL / NO SIGNUP</p>
            <h1 className={styles.title}>
              Dry Text & <em>Red Flag</em> Analyzer
            </h1>
            <p className={styles.intro}>
              Detect low-effort replies and mixed signals. Get a 0-100 interest score with
              specific green and red flag callouts. Download a shareable story card.
            </p>
          </section>

          <div className="mb-6">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/50">Or try a sample</p>
            <div className="flex flex-wrap gap-2">
              {sampleDryThreads.map((sample, i) => (
                <button
                  key={i}
                  onClick={() => loadSample(sample)}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:border-brand/30 hover:bg-white/10"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-6 rounded-3xl border border-white/10 bg-white/[0.03] p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Your Thread</h2>
              <span className="text-xs text-white/50">{messages.length}/6 messages</span>
            </div>

            <div className="space-y-3">
              {messages.map((msg, i) => (
                <div key={i} className="flex items-start gap-2">
                  <select
                    value={msg.role}
                    onChange={e => updateMessage(i, 'role', e.target.value)}
                    className="mt-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-sm text-white focus:border-brand/50 focus:outline-none"
                  >
                    <option value="them">Them</option>
                    <option value="you">You</option>
                  </select>
                  <textarea
                    value={msg.text}
                    onChange={e => updateMessage(i, 'text', e.target.value)}
                    placeholder={`Message ${i + 1}...`}
                    rows={2}
                    maxLength={500}
                    className="flex-1 resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white placeholder-white/40 focus:border-brand/50 focus:outline-none"
                  />
                  {messages.length > 2 && (
                    <button
                      onClick={() => removeMessage(i)}
                      className="mt-1.5 rounded-lg p-2 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                      aria-label="Remove message"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {messages.length < 6 && (
              <button
                onClick={addMessage}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 py-3 text-sm font-medium text-white/60 transition-colors hover:border-brand/40 hover:text-white"
              >
                <Plus size={16} /> Add message
              </button>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
                {error}
              </div>
            )}

            <button
              onClick={analyze}
              disabled={loading || messages.filter(m => m.text.trim()).length < 2}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-4 font-bold text-brand-ink transition-colors hover:bg-brand-soft disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Analyzing...
                </>
              ) : (
                <>
                  <Droplets size={18} /> Analyze Thread
                </>
              )}
            </button>
          </div>

          {result && (
            <div className="mb-8 space-y-6">
              <ScoreCard type="dry-text" result={result} thread={threadForCard} />

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="mb-2 font-bold text-white">Summary</p>
                <p className="text-sm text-white/70">{result.summary}</p>
              </div>

              <div className={styles.callout}>
                <div>
                  <p className={styles.eyebrow} style={{ color: '#633499' }}>FIX THIS THREAD</p>
                  <h2>What should you say next?</h2>
                  <p>Review your thread before generating. See what Text Wingman would say next.</p>
                </div>
                <Link
                  href="/#studio" onNavigate={transfer}
                  onClick={() => track('dry_text_fix_thread_clicked', { score: result.score })}
                  className={styles.button}
                >
                  Fix this thread <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          )}

          <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <h2 className="mb-4 text-xl font-bold text-white">What we look for</h2>
            <div className="space-y-4 text-sm text-white/70">
              <div className="grid gap-3">
                <div className="flex items-start gap-3">
                  <span className="text-lg">🟢</span>
                  <div>
                    <p className="font-bold text-emerald-400">Green Flags</p>
                    <p className="text-xs text-white/60">Questions back, enthusiasm, specific details, making plans</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-lg">🔴</span>
                  <div>
                    <p className="font-bold text-red-400">Red Flags</p>
                    <p className="text-xs text-white/60">One-word replies, no questions, delayed responses, topic changes</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-lg">🟡</span>
                  <div>
                    <p className="font-bold text-amber-400">Yellow Flags</p>
                    <p className="text-xs text-white/60">Mixed signals, unclear intent, inconsistent effort</p>
                  </div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl bg-emerald-500/10 p-3">
                  <p className="font-bold text-emerald-400">80-100: High Interest</p>
                  <p className="text-xs text-emerald-100/70">Engaged, enthusiastic responses</p>
                </div>
                <div className="rounded-xl bg-amber-500/10 p-3">
                  <p className="font-bold text-amber-400">40-79: Mixed Signals</p>
                  <p className="text-xs text-amber-100/70">Could go either way</p>
                </div>
                <div className="rounded-xl bg-blue-500/10 p-3">
                  <p className="font-bold text-blue-400">20-39: Low Effort</p>
                  <p className="text-xs text-blue-100/70">Minimal investment detected</p>
                </div>
                <div className="rounded-xl bg-gray-500/10 p-3">
                  <p className="font-bold text-gray-400">0-19: Sahara Dry</p>
                  <p className="text-xs text-gray-100/70">Classic dry texting patterns</p>
                </div>
              </div>
              <p className="text-xs text-white/50">
                This is entertainment and general guidance, not relationship advice.
                Context matters. Trust your gut.
              </p>
            </div>
          </section>

          <section className="mt-8">
            <h2 className="mb-4 text-xl font-bold text-white">More free tools</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Link
                href="/cooked"
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-brand/30"
              >
                <p className="font-bold text-white">🔥 Am I Cooked?</p>
                <p className="mt-1 text-sm text-white/60">Get your Cooked Score for any thread</p>
              </Link>
              <Link
                href="/#studio"
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-brand/30"
              >
                <p className="font-bold text-white"><Zap className="inline h-4 w-4" /> Reply Generator</p>
                <p className="mt-1 text-sm text-white/60">Get 3 reply options for any message</p>
              </Link>
            </div>
          </section>
        </div>
      </main>

      <div className={styles.mobileCta}>
        {result ? (
          <Link href="/#studio" onNavigate={transfer} className={styles.button}>
            Open in Reply Studio <ArrowRight size={16} />
          </Link>
        ) : (
          <button
            onClick={analyze}
            disabled={loading || messages.filter(m => m.text.trim()).length < 2}
            className={`${styles.button} disabled:opacity-50`}
          >
            {loading ? 'Analyzing...' : 'Analyze Thread'}
          </button>
        )}
      </div>
    </MarketingShell>
  );
}
