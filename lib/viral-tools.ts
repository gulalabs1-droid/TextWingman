import { z } from 'zod';

export const COOKED_VERDICTS: Record<string, { min: number; max: number; label: string; emoji: string }> = {
  SAFE: { min: 80, max: 100, label: 'Surprisingly Safe', emoji: '✅' },
  WARM: { min: 65, max: 79, label: 'Lightly Toasted', emoji: '🌤️' },
  SIMMER: { min: 45, max: 64, label: 'Mildly Simmering', emoji: '🔥' },
  HOT: { min: 25, max: 44, label: 'Getting Roasted', emoji: '🫠' },
  CHARRED: { min: 0, max: 24, label: 'Fully Charred', emoji: '💀' },
};

export const DRY_TEXT_VERDICTS: Record<string, { min: number; max: number; label: string; emoji: string }> = {
  HOT: { min: 80, max: 100, label: 'High Interest', emoji: '🔥' },
  WARM: { min: 60, max: 79, label: 'Cautiously Warm', emoji: '☀️' },
  LUKEWARM: { min: 40, max: 59, label: 'Mixed Signals', emoji: '🤷' },
  COOL: { min: 20, max: 39, label: 'Low Effort', emoji: '❄️' },
  FROZEN: { min: 0, max: 19, label: 'Sahara Dry', emoji: '🏜️' },
};

export type FlagType = 'green' | 'red' | 'yellow';

export type TextFlag = {
  type: FlagType;
  label: string;
  detail: string;
};

export type CookedResult = {
  score: number;
  verdict: string;
  emoji: string;
  whatWorks: string;
  biggestRisk: string;
  timestamp: number;
};

export type DryTextResult = {
  score: number;
  verdict: string;
  emoji: string;
  flags: TextFlag[];
  summary: string;
  timestamp: number;
};

export function getVerdict(score: number, verdicts: typeof COOKED_VERDICTS): { label: string; emoji: string } {
  for (const v of Object.values(verdicts)) {
    if (score >= v.min && score <= v.max) {
      return { label: v.label, emoji: v.emoji };
    }
  }
  return { label: 'Unknown', emoji: '❓' };
}

export const threadSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(['them', 'you']),
    text: z.string().min(1).max(2000),
  })).min(2).max(6),
});

export const sampleThreads: Array<{ label: string; messages: Array<{ role: 'them' | 'you'; text: string }> }> = [
  {
    label: 'The classic maybe',
    messages: [
      { role: 'them', text: 'wyd this weekend' },
      { role: 'you', text: 'not sure yet, why?' },
      { role: 'them', text: 'idk just asking' },
    ],
  },
  {
    label: 'Mixed signals',
    messages: [
      { role: 'you', text: 'had fun last night' },
      { role: 'them', text: 'haha yeah' },
      { role: 'you', text: 'we should do it again soon' },
      { role: 'them', text: 'maybe' },
    ],
  },
  {
    label: 'The ghost setup',
    messages: [
      { role: 'them', text: 'hey stranger' },
      { role: 'you', text: 'oh hey! whats up' },
      { role: 'them', text: 'nm hbu' },
      { role: 'you', text: 'just chilling, you free friday?' },
    ],
  },
  {
    label: 'Actually going well',
    messages: [
      { role: 'them', text: 'that place you recommended was actually amazing' },
      { role: 'you', text: 'told you! the tacos are unreal' },
      { role: 'them', text: 'we should go together next time' },
      { role: 'you', text: 'name the day' },
    ],
  },
];

export const sampleDryThreads: Array<{ label: string; messages: Array<{ role: 'them' | 'you'; text: string }> }> = [
  {
    label: 'One word andy',
    messages: [
      { role: 'you', text: 'how was your day?' },
      { role: 'them', text: 'good' },
      { role: 'you', text: 'do anything fun?' },
      { role: 'them', text: 'nah' },
    ],
  },
  {
    label: 'The lol loop',
    messages: [
      { role: 'you', text: 'you would not believe what happened at work' },
      { role: 'them', text: 'lol what' },
      { role: 'you', text: 'my boss accidentally sent a meme to the whole company' },
      { role: 'them', text: 'lol' },
    ],
  },
  {
    label: 'Actually engaged',
    messages: [
      { role: 'you', text: 'just finished that show you recommended' },
      { role: 'them', text: 'omg wait which one' },
      { role: 'you', text: 'the murder mystery one' },
      { role: 'them', text: 'DID YOU CRY AT THE END bc I sobbed' },
    ],
  },
];
