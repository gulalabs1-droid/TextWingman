'use client';

import { stageDraft } from '@/lib/studio-transfer';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Zap } from 'lucide-react';
import { track } from '@/lib/analytics';

type InlineTryItProps = {
  source: string;
  compact?: boolean;
};

export default function InlineTryIt({ source, compact = false }: InlineTryItProps) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;

    setLoading(true);
    track('inline_try_submit', { source, length: text.length });

    stageDraft(text);
    router.push('/#studio');
  };

  if (compact) {
    return (
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Paste what they said..."
          maxLength={500}
          className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/40 focus:border-brand/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !message.trim()}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-3 font-bold text-brand-ink transition-colors hover:bg-brand-soft disabled:opacity-50"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />}
          <span className="hidden sm:inline">Get reply</span>
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-brand/20 bg-brand/[0.05] p-4">
      <div className="mb-3">
        <p className="text-xs font-bold uppercase tracking-wider text-brand/70">TRY IT RIGHT NOW</p>
        <p className="mt-1 text-sm text-white/70">Paste the message you received and get a free reply</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <textarea
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Paste what they said..."
          rows={2}
          maxLength={500}
          className="flex-1 resize-none rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white placeholder-white/40 focus:border-brand/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !message.trim()}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-brand px-6 font-bold text-brand-ink transition-colors hover:bg-brand-soft disabled:opacity-50 sm:min-w-[140px]"
        >
          {loading ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Loading...
            </>
          ) : (
            <>
              Get my reply <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-white/50">
        No signup required · Your top reply is free
      </p>
    </form>
  );
}
