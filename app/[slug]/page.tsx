import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import { notFound } from 'next/navigation';
import MarketingShell from '@/components/MarketingShell';
import InlineTryIt from '@/components/InlineTryIt';
import { COMPARISON_PAGES, getComparisonBySlug } from '@/lib/comparison-pages';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import styles from '@/app/info.module.css';

export async function generateStaticParams() {
  return COMPARISON_PAGES.map(page => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = getComparisonBySlug(slug);
  if (!page) return { title: 'Page Not Found' };
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: { canonical: `/${page.slug}` },
    openGraph: { title: page.metaTitle, description: page.metaDescription, type: 'article' },
    twitter: { card: 'summary_large_image', title: page.metaTitle, description: page.metaDescription },
  };
}

export default async function ComparisonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getComparisonBySlug(slug);
  if (!page) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords.join(', '),
    author: { '@type': 'Organization', name: 'Gula Labs' },
    publisher: { '@type': 'Organization', name: 'Gula Labs' },
  };

  return (
    <MarketingShell hasMobileCta>
      <main className={styles.main} id="page-content">
        <div className={`${styles.content} ${styles.narrow} ${styles.withMobileCta}`}>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
          
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <span aria-current="page">{page.competitorName} Alternative</span>
          </nav>

          <article className={styles.articleBody}>
            <header className={styles.articleHero}>
              <p className={styles.eyebrow}>COMPARISON / {page.competitorName.toUpperCase()}</p>
              <h1 className={`${styles.title} ${styles.articleTitle}`}>
                Text Wingman vs {page.competitorName}
              </h1>
              <p className={styles.intro}>{page.intro}</p>
            </header>

            <section className="mb-8">
              <InlineTryIt source={`comparison_${page.slug}`} />
            </section>

            <section className={styles.articleSection}>
              <h2>What Text Wingman Does</h2>
              <ul className="space-y-3 my-4">
                {page.whatWeDo.map((item, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Check className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className={styles.articleSection}>
              <h2>How We Differ</h2>
              <div className="space-y-6 my-4">
                {page.howWeDiffer.map((item, i) => (
                  <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <h3 className="font-bold text-white mb-2">{item.point}</h3>
                    <p className="text-white/70 text-sm">{item.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.articleSection}>
              <h2>About Our Comparison</h2>
              <p className="text-white/70 text-sm leading-relaxed">
                This page describes Text Wingman and how it differs from {page.competitorName} based on publicly available information. 
                We focus on verifiable general facts: whether a product is app-based or web-based, whether it uses keyboard permissions, 
                and similar objective differences. We do not claim specific prices, ratings, or feature details about {page.competitorName} that may change. {page.competitorName} is a trademark of its respective owner. Text Wingman is a product of Gula Labs.
              </p>
            </section>

            <section className={styles.callout}>
              <div>
                <p className={styles.eyebrow} style={{ color: '#633499' }}>TRY IT FREE</p>
                <h2>See how Text Wingman works</h2>
                <p>{FREE_REPLY_LIMIT} free tries a day, no signup. Your top reply is free; unlock all 3 with Pro.</p>
              </div>
              <Link href="/#studio" className={styles.button}>
                Try it free <ArrowRight size={16} />
              </Link>
            </section>

            <section className={styles.related}>
              <p className={styles.eyebrow}>OTHER COMPARISONS</p>
              <h2>Compare Text Wingman</h2>
              <div className={styles.relatedGrid}>
                {COMPARISON_PAGES.filter(item => item.slug !== page.slug).map(item => (
                  <Link key={item.slug} href={`/${item.slug}`}>
                    vs {item.competitorName} <ArrowUpRight size={14} style={{ display: 'inline' }} />
                  </Link>
                ))}
              </div>
            </section>
          </article>
        </div>
      </main>

      <div className={styles.mobileCta}>
        <Link href="/#studio" className={styles.button}>
          Try Text Wingman free <ArrowRight size={16} />
        </Link>
      </div>
    </MarketingShell>
  );
}
