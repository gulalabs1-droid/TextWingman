export type CoachMode = 'instant' | 'auto' | 'thinking';
export type CoachEngine = 'fast' | 'preview' | 'verified' | 'deep' | 'thread';

export function coachMode(value: unknown): CoachMode {
  return value === 'instant' || value === 'thinking' ? value : 'auto';
}

export function chooseEngine(mode: CoachMode, pro: boolean, message: string, screenshot = false): CoachEngine {
  if (mode === 'instant') return 'fast';
  if (screenshot && pro) return 'deep';
  if (mode === 'thinking') return pro ? 'verified' : 'preview';
  if (!pro) return 'fast';
  if (/^(make (it|that) (shorter|warmer|bolder)|shorten (it|that)|more casual)[.! ]*$/i.test(message.trim())) return 'fast';
  const complex = message.length > 120 || /\b(boundar\w*|hurt|upset|apolog\w*|not ready|space|serious|angry|break ?up|argument|differently|conflict|uncomfortable|stop|grief|relationship|reject\w*|feel\w*|explain|analy[sz]e)\b/i.test(message);
  return complex ? 'verified' : 'fast';
}
