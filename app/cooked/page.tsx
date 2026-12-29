import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';
import CookedClient from './cooked-client';

export const metadata: Metadata = {
  title: 'Am I Cooked? - Free Text Thread Scorer | Text Wingman',
  description: 'Paste your text thread and get an instant 0-100 "Cooked Score" with a shareable 9:16 story card. Free, no signup required.',
  keywords: ['am i cooked', 'text thread analyzer', 'dating text scorer', 'am i getting ghosted', 'is he interested', 'is she interested'],
  alternates: { canonical: `${SITE_URL}/cooked` },
  openGraph: {
    title: 'Am I Cooked? - Free Text Thread Scorer',
    description: 'Paste your text thread and get an instant 0-100 "Cooked Score" with a shareable story card.',
    type: 'website',
    url: `${SITE_URL}/cooked`,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Am I Cooked? - Free Text Thread Scorer',
    description: 'Paste your text thread and get an instant 0-100 "Cooked Score" with a shareable story card.',
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Am I Cooked? Text Thread Scorer',
  url: `${SITE_URL}/cooked`,
  applicationCategory: 'UtilityApplication',
  operatingSystem: 'Web',
  description: 'Free dating text analyzer that scores your conversation thread and tells you if you\'re cooked.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
  creator: {
    '@type': 'Organization',
    name: 'Gula Labs',
  },
};

export default function CookedPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <CookedClient />
    </>
  );
}
