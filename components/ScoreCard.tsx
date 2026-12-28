'use client';

import { useRef, useCallback } from 'react';
import { Download } from 'lucide-react';
import type { CookedResult, DryTextResult, TextFlag } from '@/lib/viral-tools';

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

export default function ScoreCard({ type, result, thread }: ScoreCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const downloadCard = useCallback(async () => {
    if (!cardRef.current) return;

    try {
      const finalCanvas = document.createElement('canvas');
      finalCanvas.width = 1080;
      finalCanvas.height = 1920;
      const ctx = finalCanvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#100b1c';
      ctx.fillRect(0, 0, 1080, 1920);
      // Only export the numeric score and fixed labels, never messages or AI commentary.
      const wash = ctx.createRadialGradient(540, 900, 40, 540, 900, 980);
      wash.addColorStop(0, '#552480');
      wash.addColorStop(1, '#100b1c');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, 1080, 1920);
      ctx.textAlign = 'center';
      const label = (text: string, y: number, size: number, color = '#ffffff') => {
        ctx.fillStyle = color;
        ctx.font = 'bold ' + size + 'px sans-serif';
        ctx.fillText(text, 540, y, 940);
      };
      label('TEXT WINGMAN', 240, 40, '#d0a7ff');
      label(type === 'cooked' ? 'Am I cooked?' : 'How dry is this chat?', 560, 92);
      label(String(result.score), 1050, 390);
      label('OUT OF 100', 1150, 42, '#d0a7ff');
      label(result.verdict, 1350, 76);
      label('Scored on textwingman.app', 1680, 48, '#d0a7ff');

      const link = document.createElement('a');
      link.download = `${type}-score-${result.score}.png`;
      link.href = finalCanvas.toDataURL('image/png', 1.0);
      link.click();
    } catch (error) {
      console.error('Failed to generate image:', error);
    }
  }, [type, result.score, result.verdict]);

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
            <p className="text-[10px] text-white/40">Scored on</p>
            <p className="text-sm font-bold text-white/70">textwingman.app</p>
          </div>
        </div>
      </div>

      <button
        onClick={downloadCard}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand py-4 font-bold text-brand-ink transition-colors hover:bg-brand-soft"
      >
        <Download size={18} />
        Download 9:16 Story Card (score only)
      </button>
    </div>
  );
}
