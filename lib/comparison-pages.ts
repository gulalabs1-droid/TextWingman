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
    metaDescription: 'Looking for a Plug AI alternative? Text Wingman is web-based, needs no install, and gives you ranked reply options.',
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
  {
    slug: 'wingai-alternative',
    competitorName: 'WingAI',
    metaTitle: 'Text Wingman vs WingAI - AI Dating Assistant Comparison',
    metaDescription: 'Looking for a WingAI alternative? Text Wingman is web-based, free to try, and gives you three reply options to compare before sending.',
    intro: 'WingAI is an AI dating assistant app designed to help with dating conversations. Here\'s how Text Wingman offers a different approach you can try right now.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries a day on the web — no app install needed`,
      'Paste a screenshot or text; compare three reply tones with Pro',
      'Web-based — works on any device with a browser instantly',
      'You review, edit, and send every reply yourself',
      `Try free, then ${PLAN_PRICES.pass7.displayAmount} for a 7-day pass or ${PLAN_PRICES.monthly.displayAmount}/mo for Pro`,
    ],
    howWeDiffer: [
      { point: 'No app download needed', detail: 'Text Wingman runs entirely in your browser. Start using it in seconds without installing anything.' },
      { point: 'Screenshot support built-in', detail: 'Upload a conversation screenshot and we extract the text automatically. No retyping needed.' },
      { point: 'Three tones to compare', detail: 'Get shorter, spicier, and softer versions with Pro. Pick what actually sounds like you.' },
      { point: 'Privacy-first design', detail: 'We only see what you paste. No account required to try, no background access to your messages.' },
    ],
    keywords: ['wingai alternative', 'wing ai dating app', 'ai dating assistant', 'dating text helper app'],
  },
  {
    slug: 'chatgpt-dating-alternative',
    competitorName: 'ChatGPT for Dating',
    metaTitle: 'Text Wingman vs ChatGPT for Dating Texts - Purpose-Built Comparison',
    metaDescription: 'Using ChatGPT for dating texts? Text Wingman is built specifically for text conversations with screenshot support, ranked replies, and no prompt engineering.',
    intro: 'Many people use ChatGPT to help craft dating texts, but it requires prompt engineering and doesn\'t understand conversation context the same way. Here\'s how Text Wingman is built specifically for this use case.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries a day — no prompt writing required`,
      'Paste text or upload a screenshot; get replies instantly',
      'Three ranked reply options with Pro: shorter, spicier, softer',
      'Built for dating conversations with context-aware suggestions',
      `From ${PLAN_PRICES.pass7.displayAmount} for 7 days to ${PLAN_PRICES.monthly.displayAmount}/mo unlimited`,
    ],
    howWeDiffer: [
      { point: 'No prompt engineering', detail: 'Just paste the message you received. No need to explain context or craft the perfect prompt.' },
      { point: 'Screenshot support', detail: 'Upload a conversation screenshot directly. ChatGPT can\'t see images in the same focused way.' },
      { point: 'Dating-specific tuning', detail: 'Text Wingman is built for text conversations. It understands dating context, tone, and what actually works.' },
      { point: 'Three options, not one', detail: 'Compare three different approaches instead of regenerating until ChatGPT gives you something usable.' },
    ],
    keywords: ['chatgpt dating texts', 'chatgpt for texting', 'ai dating text help', 'better than chatgpt dating'],
  },
  {
    slug: 'best-free-texting-coach',
    competitorName: 'Free Texting Coaches',
    metaTitle: 'Best Free Web-Based Texting Coach in 2025 | Text Wingman',
    metaDescription: 'Looking for the best free texting coach online? Text Wingman offers 3 free tries daily, screenshot support, and ranked reply options with no signup required.',
    intro: 'If you\'re looking for a free, web-based texting coach that actually helps without requiring an app download or account creation, here\'s what Text Wingman offers.',
    whatWeDo: [
      `${FREE_REPLY_LIMIT} free tries every day, no signup or card required`,
      'Paste text or upload screenshots — works immediately',
      'Get your top reply free; unlock all 3 options with Pro',
      'Web-based — no app to download, works on any device',
      `Pro starts at ${PLAN_PRICES.pass7.displayAmount} for a 7-day pass when you need more`,
    ],
    howWeDiffer: [
      { point: 'Actually free to try', detail: `${FREE_REPLY_LIMIT} free uses every day without creating an account or entering payment info. Try it right now.` },
      { point: 'No app required', detail: 'Runs in your browser on phone, tablet, or desktop. Nothing to install or update.' },
      { point: 'Screenshot support', detail: 'Don\'t want to type? Upload a screenshot and we\'ll read the conversation for you.' },
      { point: 'Privacy by default', detail: 'No account needed. We don\'t access your keyboard, contacts, or messages. You paste only what you want help with.' },
    ],
    keywords: ['best free texting coach', 'free dating text help', 'free ai text assistant', 'web texting coach 2025'],
  },
];

export function getComparisonBySlug(slug: string): ComparisonPage | undefined {
  return COMPARISON_PAGES.find(p => p.slug === slug);
}
