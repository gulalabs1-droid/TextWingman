'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/Logo';
import { Sparkles, MessageCircle } from 'lucide-react';
import { track } from '@/lib/analytics';
import { FREE_REPLY_LIMIT, REPLY_USAGE_WINDOW_HOURS } from '@/lib/usage-limits';

type ShareData = {
  theirMessage: string;
  myReply: string;
  tone?: 'shorter' | 'spicier' | 'softer';
  type?: 'best' | 'playful' | 'direct' | 'escalation';
};

const TONE_CONFIG = {
  shorter: {
    label: 'Shorter',
    gradient: 'from-blue-500 to-cyan-500',
    emoji: '⚡',
  },
  spicier: {
    label: 'Spicier',
    gradient: 'from-rose-500 to-pink-500',
    emoji: '🔥',
  },
  softer: {
    label: 'Softer',
    gradient: 'from-green-500 to-emerald-500',
    emoji: '💚',
  },
  best: {
    label: 'Best Option',
    gradient: 'from-green-500 to-emerald-500',
    emoji: '✅',
  },
  playful: {
    label: 'Playful',
    gradient: 'from-violet-400 to-emerald-500',
    emoji: '😏',
  },
  direct: {
    label: 'Direct',
    gradient: 'from-blue-500 to-cyan-500',
    emoji: '🎯',
  },
  escalation: {
    label: 'Escalation',
    gradient: 'from-orange-500 to-red-500',
    emoji: '🔥',
  },
};

export default function SharePage() {
  const params = useParams();
  const router = useRouter();
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      if (params.slug) {
        // Convert base64url to standard base64
        let base64 = (params.slug as string)
          .replace(/-/g, '+')
          .replace(/_/g, '/');
        // Add padding if needed
        while (base64.length % 4) {
          base64 += '=';
        }
        // Decode as UTF-8 so emoji and accented letters survive (atob alone yields raw bytes).
        const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
        const data = JSON.parse(new TextDecoder().decode(bytes));
        setShareData(data);
        track('share_card_view', {
          source: 'shared_reply',
          tone: data.type || data.tone || 'best',
        });
      }
    } catch (err) {
      console.error('Share decode error:', err);
      setError(true);
    }
  }, [params.slug]);

  if (error) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center p-4">
        <Card className="max-w-md w-full bg-panel border border-line">
          <CardContent className="p-8 text-center space-y-4">
            <div className="text-6xl mb-4">😅</div>
            <h1 className="text-2xl font-bold text-cream">Oops!</h1>
            <p className="text-sage">This share link isn&apos;t valid.</p>
            <Button asChild className="bg-brand text-brand-ink hover:bg-brand-soft">
              <Link href="/app">Try Text Wingman</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!shareData) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  const styleKey = shareData.type || shareData.tone || 'best';
  // Unknown styles (Deep Analysis styles, edited links) fall back instead of crashing the page.
  const config = TONE_CONFIG[styleKey as keyof typeof TONE_CONFIG] || TONE_CONFIG.best;

  const handleTryThis = () => {
    try {
      sessionStorage.setItem('tw_prefill_message', shareData.theirMessage);
    } catch {}
    track('share_card_cta_click', { source: 'shared_reply', tone: styleKey });
    const nextParams = new URLSearchParams({
      src: 'share',
      mode: 'fast',
      prefill: '1',
      via: 'share',
      utm_source: 'share',
      utm_medium: 'referral',
      utm_campaign: 'share_card',
      utm_content: styleKey,
    });
    router.push(`/app?${nextParams.toString()}`);
  };

  return (
    <div className="min-h-screen bg-ink py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <Link href="/" className="inline-block transition-transform hover:scale-105">
            <Logo size="lg" showText={true} />
          </Link>
          <div className="space-y-2">
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Check out this reply! 🔥
            </h1>
            <p className="text-brand-soft">
              AI-powered by Text Wingman
            </p>
          </div>
        </div>

        {/* Share Card */}
        <Card className="bg-panel border border-line shadow-2xl shadow-black/40 rounded-3xl overflow-hidden">
          <div className={`h-2 bg-gradient-to-r ${config.gradient}`} />
          
          <CardContent className="p-8 space-y-6">
            {/* Their Message */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-sage">
                <MessageCircle className="h-4 w-4" />
                <span>They said:</span>
              </div>
              <div className="bg-white/[0.05] rounded-2xl p-4 border-l-4 border-line">
                <p className="text-cream text-lg italic">
                  &ldquo;{shareData.theirMessage}&rdquo;
                </p>
              </div>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-line to-transparent" />
              <Sparkles className="h-5 w-5 text-brand" />
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-line to-transparent" />
            </div>

            {/* My Reply */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-sage">
                <div className={`w-3 h-3 rounded-full bg-gradient-to-r ${config.gradient}`} />
                <span>I replied with ({config.label} {config.emoji}):</span>
              </div>
              <div className="bg-brand rounded-2xl p-6">
                <p className="text-brand-ink text-lg font-medium leading-relaxed">
                  &ldquo;{shareData.myReply}&rdquo;
                </p>
              </div>
            </div>

            {/* Success Badge */}
            <div className="flex items-center justify-center gap-2 py-4">
              <div className="border border-brand/30 bg-brand/10 text-brand px-6 py-2 rounded-full font-bold text-sm">
                ✨ Crafted with AI
              </div>
            </div>
          </CardContent>
        </Card>

        {/* CTA */}
        <div className="text-center space-y-4">
          <p className="text-cream text-lg font-medium">
            Want perfect replies like this?
          </p>
          <Button
            onClick={handleTryThis}
            size="lg"
            className="bg-brand text-brand-ink hover:bg-brand-soft rounded-2xl font-bold text-lg px-8 h-14 transition-all active:scale-[0.98]"
          >
            <Sparkles className="h-5 w-5 mr-2" />
            Try this exact scenario free
          </Button>
          <p className="text-sage text-sm">
            Get {FREE_REPLY_LIMIT} free uses per {REPLY_USAGE_WINDOW_HOURS} hours, with three reply options per generation ⚡
          </p>
        </div>

        {/* Features */}
        <div className="grid grid-cols-3 gap-4 pt-8">
          <div className="text-center space-y-2">
            <div className="text-3xl">⚡</div>
            <p className="text-brand-soft text-sm font-medium">Instant Replies</p>
          </div>
          <div className="text-center space-y-2">
            <div className="text-3xl">🎯</div>
            <p className="text-brand-soft text-sm font-medium">3 Tones</p>
          </div>
          <div className="text-center space-y-2">
            <div className="text-3xl">✨</div>
            <p className="text-brand-soft text-sm font-medium">AI-Powered</p>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center pt-8 border-t border-white/10">
          <p className="text-sage/70 text-xs">
            &copy; {new Date().getFullYear()} Text Wingman. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
