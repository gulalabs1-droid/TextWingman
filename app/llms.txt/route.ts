import { SEO_GUIDES } from '@/lib/seo-guides';

const LLMS_CONTENT = `# Text Wingman

> A kind, anti-pickup-artist dating-text reply coach by Gula Labs.

Text Wingman helps you figure out what to say next when texting someone you like. Paste their message or upload a screenshot, and get 3 thoughtful reply options with explanations for why each one works. No manipulation tactics, no games, just genuine, respectful communication.

## Free offer

3 free tries a day, no signup required. Your top reply is free; unlock all 3 with Pro.

## Pricing

- 7-Day Pass: $4.99
- Pro: $12.99/mo
- Annual: $99.99/year

## Free tools

- [Am I Cooked?](https://textwingman.app/cooked) — Paste a conversation and get an honest read on where things stand.
- [Dry Text Score](https://textwingman.app/dry-text-score) — Find out if your texts are too dry.

## Pricing page

- [Pricing](https://textwingman.app/pricing)

## Texting guides

${SEO_GUIDES.map(guide => `- [${guide.title}](https://textwingman.app/guides/${guide.slug})`).join('\n')}

## About

Text Wingman is made by Gula Labs. We believe good texting advice should help people connect authentically, not manipulate or play games.
`;

export async function GET() {
  return new Response(LLMS_CONTENT, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
    },
  });
}
