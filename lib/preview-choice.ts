import { validateQuickReplies } from './quick-reply';
import { replySafetyInstructions } from './reply-safety';

export const goals = {
  reconnect: 'Reopen contact slowly. Offer one small step, without promising forgiveness.',
  distance: 'Kindly keep distance. No question, invitation, or implied future contact.',
  time: 'Acknowledge the message and ask for time. Do not promise a follow-up.',
};
export type Goal = keyof typeof goals;
export function goalFor(value: unknown): Goal | undefined {
  return typeof value === 'string' && Object.hasOwn(goals,value) ? value as Goal : undefined;
}

export function rankedReplies(input: unknown, message: string, context: string, goal?: Goal) {
  const options = validateQuickReplies(input);
  const safety = replySafetyInstructions(message);
  const tender = /think about you|been a long time|miss (you|u)|love you|i['’]?m sorry|thinking of you|i feel|i wish|scared|grief|passed away|your loss/i.test(message);
  const order = safety.startsWith('BOUNDARY') || goal === 'distance'
    ? [0,2,1] : tender || safety || goal || context === 'family' ? [2,0,1] : [0,2,1];
  const stock = /\b(thanks? (?:you )?for reaching out|i appreciate you reaching out|thank you for sharing|hope this finds you well)\b/i;
  const penalty = (text: string) => {
    if (stock.test(text)) return 3;
    if (goal === 'distance' && /\?|\b(let['’]s|call me|meet up)\b/i.test(text)) return 2;
    if (goal === 'time' && /\b(i['’]ll|i will) (call|text|reply|get back)\b/i.test(text)) return 2;
    if (tender && !safety && !goal && /^(hey[ ,]+(dad|mom)[.! ]*)?(thanks|thank you|i hear you|ok(ay)?)[.! ]*$/i.test(text.trim())) return 1;
    return 0;
  };
  const ranked = order.map(i=>options[i]).sort((a,b)=>penalty(a.text)-penalty(b.text));
  return ranked;
}

export function opening(text:string) {
  const words = text.trim().split(/\s+/);
  return words.length < 3 ? null : words.slice(0,Math.min(3,words.length-2)).join(' ') + '…';
}
