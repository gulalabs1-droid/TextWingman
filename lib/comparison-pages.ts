import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import { PLAN_PRICES } from '@/lib/pricing';

export type ComparisonPage = {
  slug: string;
  competitorName: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  whatWeDo: string[];
  howWeDiffer: { point: string; detail: string }[];
  keywords: string[];
};

export const COMPARISON_PAGES: ComparisonPage[] = [
  {
    slug: 'plug-ai-alternative',
    competitorName: 'Plug AI',
    metaTitle: 'Text Wingman vs Plug AI - Compare AI Dating Text Apps',
    metaDescription: 'Looking for an alternative to Plug AI? Text Wingman is web-based, requires no install or keyboard Full Access, and gives you ranked reply options you review before sending.',
    intro: 'Plug AI is an AI-powered dating assistant available as a mobile app. If you\'re exploring alternatives, here\'s how Text Wingman offers a different approach.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries a day on the web — your top reply is free, unlock all 3 with Pro`,
      'Paste a screenshot or text; get three ranked reply options with Pro',
      'No app to install, no keyboard Full Access required',
      'You copy, edit, and send every reply yourself',
      `7-day pass for ${PLAN_PRICES.pass7.displayAmount} or Pro subscriptions starting at ${PLAN_PRICES.monthly.displayAmount}/mo`,
    ],
    howWeDiffer: [
      { point: 'Web-based, not an app', detail: 'Text Wingman runs in your browser. No app install means no keyboard permissions, no background access, and nothing to update.' },
      { point: 'No keyboard Full Access', detail: 'Some keyboard-based AI apps request Full Access to read your typing. Text Wingman only sees the text or screenshot you choose to paste.' },
      { point: 'Coach, not autopilot', detail: 'Text Wingman gives you options to choose from and edit. You decide what to send, every time.' },
      { point: 'Ranked reply options', detail: 'Each generation gives you three different approaches: shorter, spicier, and softer. Compare tones before choosing.' },
    ],
    keywords: ['plug ai alternative', 'plug ai vs text wingman', 'ai dating assistant', 'dating text helper'],
  },
  {
    slug: 'rizz-app-alternative',
    competitorName: 'Rizz App',
    metaTitle: 'Text Wingman vs Rizz App - AI Text Reply Comparison',
    metaDescription: 'Considering an alternative to Rizz App? Text Wingman is web-based, doesn\'t require a keyboard install, and shows you three reply options to choose from.',
    intro: 'Rizz App is a popular AI dating assistant available as a mobile keyboard. If you\'re looking for a different approach, here\'s how Text Wingman compares.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries a day without an account — your top reply is free`,
      'Web-based — works on any device with a browser',
      'Three ranked options per generation with Pro (shorter, spicier, softer)',
      'You review and edit before copying to your messaging app',
      `Passes from ${PLAN_PRICES.pass7.displayAmount}, subscriptions from ${PLAN_PRICES.monthly.displayAmount}/mo`,
    ],
    howWeDiffer: [
      { point: 'No app or keyboard install', detail: 'Text Wingman is entirely web-based. No permissions, no keyboard access, no background processes.' },
      { point: 'Paste a screenshot', detail: 'Upload a conversation screenshot and we extract the text. Great for visual context without typing it out.' },
      { point: 'Compare three tones', detail: 'Instead of one suggestion, get three options at different energy levels and pick what fits.' },
      { point: 'Privacy by design', detail: 'We only see the text you paste. No access to your keyboard, contacts, or messaging apps.' },
    ],
    keywords: ['rizz app alternative', 'rizz ai alternative', 'dating text ai', 'ai wingman app'],
  },
  {
    slug: 'yourmove-ai-alternative',
    competitorName: 'YourMove AI',
    metaTitle: 'Text Wingman vs YourMove AI - Dating Text Helper Comparison',
    metaDescription: 'Exploring YourMove AI alternatives? Text Wingman offers web-based AI text help with three ranked replies, no app install, and free uses to try.',
    intro: 'YourMove AI is an AI dating assistant that helps with openers and replies. Here\'s how Text Wingman offers a similar service with some key differences.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries per day, no signup needed — your top reply is free`,
      'Three reply options per generation with Pro to compare tones',
      'Paste text or upload a conversation screenshot',
      'Web-based — no app to download or permissions to grant',
      `One-time passes from ${PLAN_PRICES.pass7.displayAmount}, Pro from ${PLAN_PRICES.monthly.displayAmount}/mo`,
    ],
    howWeDiffer: [
      { point: 'No app download', detail: 'Text Wingman works in your browser on any device. Start using it in seconds.' },
      { point: 'Three options, not one', detail: 'Each generation gives you shorter, spicier, and softer versions. Choose what matches your style.' },
      { point: 'Screenshot support', detail: 'Upload a conversation screenshot and we\'ll read the text for you. Easier than typing it out.' },
      { point: 'You control the send', detail: 'Text Wingman is a coach, not an auto-sender. Review, edit, and copy every reply yourself.' },
    ],
    keywords: ['yourmove ai alternative', 'yourmove ai vs text wingman', 'ai dating helper', 'text reply ai'],
  },
  {
    slug: 'keys-ai-alternative',
    competitorName: 'Keys AI',
    metaTitle: 'Text Wingman vs Keys AI - AI Dating Keyboard Comparison',
    metaDescription: 'Looking for a Keys AI alternative? Text Wingman is web-based with no keyboard permissions needed, offers three reply options, and lets you try free.',
    intro: 'Keys AI is an AI-powered keyboard for dating conversations. If you prefer not to install a keyboard app, here\'s how Text Wingman offers an alternative approach.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries a day on the web — your top reply is free`,
      'No keyboard install or Full Access permission needed',
      'Three different reply tones to compare with Pro',
      'Paste text or upload a screenshot',
      `${PLAN_PRICES.pass7.displayAmount} 7-day pass or ${PLAN_PRICES.monthly.displayAmount}/mo subscription`,
    ],
    howWeDiffer: [
      { point: 'Web-based, not a keyboard', detail: 'Text Wingman runs in your browser. No keyboard permissions means your typing stays private everywhere else.' },
      { point: 'No background access', detail: 'Keyboard apps can request Full Access to read all your typing. Text Wingman only sees what you paste into it.' },
      { point: 'Compare before sending', detail: 'Get three options at different tones. Pick what sounds like you, then copy and edit before sending.' },
      { point: 'Works on any device', detail: 'Desktop, tablet, or phone — if it has a browser, it works. No app to keep updated.' },
    ],
    keywords: ['keys ai alternative', 'keys ai dating', 'ai keyboard dating', 'dating reply keyboard'],
  },
];

export function getComparisonBySlug(slug: string): ComparisonPage | undefined {
  return COMPARISON_PAGES.find(p => p.slug === slug);
}
