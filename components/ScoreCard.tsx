'use client';

import { useRef, useCallback, useState } from 'react';
import { Download, Share2, Link as LinkIcon, Check } from 'lucide-react';
import type { CookedResult, DryTextResult, TextFlag } from '@/lib/viral-tools';
import { track } from '@/lib/analytics';
import { SITE_URL } from '@/lib/site';

type ScoreCardProps = {
  type: 'cooked' | 'dry-text';
  result: CookedResult | DryTextResult;
  thread: Array<{ role: 'them' | 'you'; text: string }>;
};

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + '…';
}

function FlagBadge({ flag }: { flag: TextFlag }) {
  const colors = {
    green: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    red: 'bg-red-500/20 text-red-300 border-red-500/30',
    yellow: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  };
  const icons = { green: '✓', red: '⚠', yellow: '?' };
  return (
    <div className={`rounded-xl border px-3 py-2 ${colors[flag.type]}`}>
      <span className="font-bold">{icons[flag.type]} {flag.label}</span>
      <p className="mt-1 text-xs opacity-80">{flag.detail}</p>
    </div>
  );
}

const SCALE_EXPLAINER = {
  cooked: '0 = fully cooked · 100 = totally safe',
  'dry-text': '0 = bone dry · 100 = high interest',
};

// Use ?src=share_card for attribution (unified across tools) with UTM params
const SHARE_URL = {
  cooked: `${SITE_URL}/cooked?src=cooked_share&utm_source=cooked_share&utm_medium=referral&utm_campaign=scorecard`,
  'dry-text': `${SITE_URL}/dry-text-score?src=dry_text_share&utm_source=dry_text_share&utm_medium=referral&utm_campaign=scorecard`,
};

const SHARE_TEXT = {
  cooked: 'I just scored my text thread. Am I cooked? Find out at',
  'dry-text': 'I just analyzed my texts for dry energy. Check yours at',
};

// Text-only emoji fallbacks for canvas rendering (canvas can't render color emoji reliably)
const EMOJI_TEXT: Record<string, string> = {
  '✅': '✓',
  '🔥': '~',
  '💀': '☠',
  '🌤️': '○',
  '🫠': '~',
  '☀️': '○',
  '🤷': '?',
  '❄️': '*',
  '🏜️': '~',
};

export default function ScoreCard({ type, result, thread }: ScoreCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [notice, setNotice] = useState('');

  const generateCardBlob = useCallback(async (): Promise<Blob | null> => {
    // Privacy: only export the numeric score, verdict, and fixed labels.
    // Never include user messages, AI commentary (whatWorks, biggestRisk), or flags.
    try {
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = 1080;
      finalCanvas.height = 1920;
      const ctx = finalCanvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#100b1c';
      ctx.fillRect(0, 0, 1080, 1920);
      
      const wash = ctx.createRadialGradient(540, 900, 40, 540, 900, 980);
      wash.addColorStop(0, '#552480');
      wash.addColorStop(1, '#100b1c');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, 1080, 1920);
      ctx.textAlign = 'center';
      
      const label = (text: string, y: number, size: number, color = '#ffffff') => {
        ctx.fillStyle = color;
        ctx.font = 'bold ' + size + 'px sans-serif';
        ctx.fillText(text, 540, y, 1000);
      };
      
      // Header
      label('TEXT WINGMAN', 180, 42, '#d0a7ff');
      label(type === 'cooked' ? 'Am I Cooked?' : 'Dry Text Analyzer', 480, 86);
      
      // Score
      ctx.font = 'bold 320px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(result.score), 540, 920);
      
      label('OUT OF 100', 1020, 44, '#d0a7ff');
      
      // Scale explainer - LARGER and HIGHER CONTRAST
      ctx.fillStyle = '#ffffffcc';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText(SCALE_EXPLAINER[type], 540, 1110);
      
      // Verdict
      label(result.verdict, 1280, 72);
      
      // Emoji fallback for canvas (use text symbol instead of color emoji)
      const emojiText = EMOJI_TEXT[result.emoji] || result.emoji;
      ctx.font = 'bold 100px sans-serif';
      ctx.fillStyle = '#d0a7ff';
      ctx.fillText(emojiText, 540, 1420);
      
      // Divider
      ctx.beginPath();
      ctx.moveTo(100, 1520);
      ctx.lineTo(980, 1520);
      ctx.strokeStyle = '#ffffff30';
      ctx.lineWidth = 2;
      ctx.stroke();
      
      // CTA - LARGER and HIGHER CONTRAST
      ctx.fillStyle = '#ffffffbb';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText('Score your own thread at', 540, 1620);
      
      ctx.fillStyle = '#d0a7ff';
      ctx.font = 'bold 48px sans-serif';
      const toolPath = type === 'cooked' ? '/cooked' : '/dry-text-score';
      ctx.fillText(`textwingman.app${toolPath}`, 540, 1700);
      
      // Footer
      ctx.fillStyle = '#ffffff40';
      ctx.font = '28px sans-serif';
      ctx.fillText('by Gula Labs', 540, 1820);

      return new Promise<Blob | null>((resolve) => {
        finalCanvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
      });
    } catch (error) {
      console.error('Failed to generate image:', error);
      return null;
    }
  }, [type, result.score, result.verdict, result.emoji]);

  const downloadCard = useCallback(async () => {
    const blob = await generateCardBlob();
    if (!blob) return setNotice('Image unavailable. Copy the tool link instead.');

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${type}-score-${result.score}.png`;
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    
    track(`${type === 'cooked' ? 'cooked' : 'dry_text'}_card_downloaded`, { 
      score: result.score, 
      verdict: result.verdict 
    });
  }, [generateCardBlob, type, result.score, result.verdict]);

  const shareCard = useCallback(async () => {
    setNotice('');
    const shareUrl = SHARE_URL[type];
    // Share text without URL (URL goes in url field to avoid duplication)
    const shareTextOnly = SHARE_TEXT[type];
    
    const blob = await generateCardBlob();
    
    // Try native share with image file
    if (blob && navigator.share && navigator.canShare) {
      const file = new File([blob], `${type}-score-${result.score}.png`, { type: 'image/png' });
      const shareData = {
        text: shareTextOnly,
        url: shareUrl,
        files: [file],
      };
      
      if (navigator.canShare({files: [file]})) {
        try {
          await navigator.share(shareData);
          track(`${type === 'cooked' ? 'cooked' : 'dry_text'}_card_shared`, { 
            score: result.score, 
            verdict: result.verdict,
            method: 'native_share_image'
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return; // User cancelled - not an error, don't track
          }
          setNotice('Image sharing unavailable. Trying the link instead.');
        }
      }
    }
    
    // Fallback: try native share with link only (no image)
    if (navigator.share) {
      try {
        await navigator.share({ text: shareTextOnly, url: shareUrl });
        track(`${type === 'cooked' ? 'cooked' : 'dry_text'}_card_shared`, { 
          score: result.score, 
          verdict: result.verdict,
          method: 'native_share_link'
        });
        setNotice('');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return; // User cancelled - not an error, don't track
        }
        setNotice('Sharing unavailable. Trying to copy the link.');
      }
    }
    
    // Final fallback: copy link to clipboard
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
      setNotice('Link copied. Paste it into your chat.');
      track(`${type === 'cooked' ? 'cooked' : 'dry_text'}_link_copied`, {
        score: result.score, 
        verdict: result.verdict,
        fallback: true
      });
    } catch {
      setNotice('Copy this link manually: ' + shareUrl);
    }
  }, [generateCardBlob, type, result.score, result.verdict]);

  const copyLink = useCallback(async () => {
    setNotice('');
    const shareUrl = SHARE_URL[type];
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
      track(`${type === 'cooked' ? 'cooked' : 'dry_text'}_link_copied`, { 
        score: result.score
      });
    } catch {
      setNotice('Copy this link manually: ' + shareUrl);
    }
  }, [type, result.score]);

  const isCookedResult = (r: CookedResult | DryTextResult): r is CookedResult => 'whatWorks' in r;

  return (
    <div className="space-y-4">
      <div
        ref={cardRef}
        className="relative mx-auto aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-3xl border border-white/10 bg-ink p-6 shadow-2xl"
        style={{ background: 'linear-gradient(180deg, #1a1128 0%, #100b1c 50%, #0a0612 100%)' }}
      >
        <div className="flex h-full flex-col">
          <div className="mb-4 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-brand/70">
              {type === 'cooked' ? 'AM I COOKED?' : 'DRY TEXT ANALYZER'}
            </p>
          </div>

          <div className="mb-4 flex-shrink-0 rounded-2xl border border-white/10 bg-white/5 p-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-white/50">THE THREAD</p>
            <div className="space-y-1.5">
              {thread.slice(0, 4).map((msg, i) => (
                <p key={i} className={`text-xs leading-tight ${msg.role === 'you' ? 'text-brand' : 'text-white/80'}`}>
                  <span className="font-semibold">{msg.role === 'you' ? 'You' : 'Them'}:</span> {truncate(msg.text, 50)}
                </p>
              ))}
              {thread.length > 4 && (
                <p className="text-[10px] text-white/40">+{thread.length - 4} more</p>
              )}
            </div>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-2 text-6xl">{result.emoji}</div>
            <div className="mb-1 text-5xl font-black text-white">{result.score}</div>
            <p className="text-lg font-bold text-brand">{result.verdict}</p>
            <p className="mt-2 text-xs font-medium text-white/60">{SCALE_EXPLAINER[type]}</p>
          </div>

          {isCookedResult(result) ? (
            <div className="mt-auto space-y-2 text-left">
              <div className="rounded-xl bg-emerald-500/10 p-2.5">
                <p className="text-[10px] font-bold uppercase text-emerald-400">What&apos;s working</p>
                <p className="mt-0.5 text-xs text-emerald-100">{truncate(result.whatWorks, 80)}</p>
              </div>
              <div className="rounded-xl bg-red-500/10 p-2.5">
                <p className="text-[10px] font-bold uppercase text-red-400">Biggest risk</p>
                <p className="mt-0.5 text-xs text-red-100">{truncate(result.biggestRisk, 80)}</p>
              </div>
            </div>
          ) : (
            <div className="mt-auto space-y-1.5">
              {(result as DryTextResult).flags.slice(0, 2).map((flag, i) => (
                <FlagBadge key={i} flag={flag} />
              ))}
            </div>
          )}

          <div className="mt-4 border-t border-white/10 pt-3 text-center">
            <p className="text-xs font-medium text-white/60">Score your own thread at</p>
            <p className="text-sm font-bold text-brand">textwingman.app{type === 'cooked' ? '/cooked' : '/dry-text-score'}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={shareCard}
          className="flex items-center justify-center gap-2 rounded-2xl bg-brand py-4 font-bold text-brand-ink transition-colors hover:bg-brand-soft"
        >
          <Share2 size={18} />
          Share
        </button>
        <button
          onClick={downloadCard}
          className="flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 py-4 font-bold text-white transition-colors hover:bg-white/10"
        >
          <Download size={18} />
          Download
        </button>
      </div>
      
      {notice && <p role="status" className="break-all text-sm text-white">{notice}</p>}

      <button
        onClick={copyLink}
        className="flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm text-white/50 transition-colors hover:text-white/70"
      >
        {linkCopied ? (
          <>
            <Check size={14} />
            Link copied!
          </>
        ) : (
          <>
            <LinkIcon size={14} />
            Copy link to this tool
          </>
        )}
      </button>
    </div>
  );
}
