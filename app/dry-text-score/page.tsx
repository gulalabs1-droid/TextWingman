import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';
import DryTextClient from './dry-text-client';

export const metadata: Metadata = {
  title: 'Dry Text & Red Flag Analyzer - Free Tool | Text Wingman',
  description: 'Detect low-effort texts, mixed signals, and red flags. Get a 0-100 interest score with green/red flag callouts and a shareable story card.',
  keywords: ['dry text analyzer', 'red flags texting', 'is he interested', 'one word replies', 'mixed signals', 'green flags dating'],
  alternates: { canonical: `${SITE_URL}/dry-text-score` },
  openGraph: {
    title: 'Dry Text & Red Flag Analyzer',
    description: 'Detect low-effort texts, mixed signals, and red flags. Get a shareable interest score.',
    type: 'website',
    url: `${SITE_URL}/dry-text-score`,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dry Text & Red Flag Analyzer',
    description: 'Detect low-effort texts, mixed signals, and red flags. Get a shareable interest score.',
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Dry Text & Red Flag Analyzer',
  url: `${SITE_URL}/dry-text-score`,
  applicationCategory: 'UtilityApplication',
  operatingSystem: 'Web',
  description: 'Free tool to detect low-effort texts, mixed signals, and dating red flags with a shareable score.',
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

export default function DryTextScorePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <DryTextClient />
    </>
  );
}
