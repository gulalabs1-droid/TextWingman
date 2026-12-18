import type { Metadata } from 'next';
import MarketingShell from '@/components/MarketingShell';
import { SUPPORT_EMAIL } from '@/lib/contact';
import styles from '@/app/info.module.css';

export const metadata: Metadata = {
  title: 'Terms of Service | Text Wingman',
  description: 'Read the terms that apply when you use Text Wingman.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return <MarketingShell><main className={styles.main} id="page-content"><div className={`${styles.content} ${styles.narrow}`}>
    <header className={`${styles.hero} ${styles.legalHero}`}><p className={styles.eyebrow}>THE FINE PRINT / TERMS OF SERVICE</p><h1 className={styles.title}>THE <em>TERMS.</em></h1><p className={styles.intro}>The terms that apply when you use Text Wingman.</p></header>
    <div className={styles.legalDoc}><p className={styles.legalDate}>Terms previously updated April 2026. Pricing and Apple In-App Purchase terms updated December 2026.</p>
      <section><h2>1. Acceptance of Terms</h2><p>By using Text Wingman, you agree to these Terms of Service. If you don&apos;t agree, please don&apos;t use our service.</p></section>
      <section><h2>2. Description of Service</h2><p>Text Wingman is an AI-powered tool that helps you craft text message replies. We provide suggestions based on your input, but you are responsible for the messages you send.</p></section>
      <section><h2>3. User Responsibilities</h2><ul><li>You must be 18 years or older to use this service</li><li>You are responsible for how you use our suggestions</li><li>Do not use the service for harassment, spam, or illegal purposes</li><li>Keep your account credentials secure</li></ul></section>
      <section><h2>4. Subscriptions &amp; Payments</h2>
        <h3>Free Tier</h3>
        <p>Free users receive 3 reply generations within any rolling 24-hour period. Each generation includes one reply option. Free usage resets automatically — no signup required.</p>
        <h3>Paid Plans</h3>
        <p>Paid plans unlock unlimited replies with three options per generation (shorter, spicier, softer), plus Coach Mode and saved history. Current pricing:</p>
        <ul>
          <li><strong>7-Day Pass:</strong> $4.99 USD one-time purchase. Access expires 7 days from purchase and does not renew.</li>
          <li><strong>Pro Monthly:</strong> $12.99 USD/month ($6.49 USD introductory price for the first month for new subscribers). Auto-renews monthly until cancelled.</li>
          <li><strong>Pro Annual:</strong> $99.99 USD/year (equivalent to $8.33/month). Auto-renews annually until cancelled.</li>
        </ul>
        <h3>Apple In-App Purchases</h3>
        <p>On iOS and macOS, purchases are processed through Apple In-App Purchase. Payment is charged to your Apple ID account at confirmation of purchase. Subscriptions automatically renew unless auto-renew is turned off at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period at the rate of the selected plan. You can manage and cancel subscriptions by going to your Account Settings on the App Store after purchase.</p>
        <h3>Web Purchases</h3>
        <p>On the web, payments are handled by Stripe. Paid subscriptions auto-renew unless cancelled. Review any promotional or trial terms at checkout. You can cancel anytime from your account settings.</p>
        <h3>Restore Purchases</h3>
        <p>If you reinstall the app or switch devices, you can restore your previous purchases using the Restore Purchases option in the app settings.</p>
      </section>
      <section><h2>5. Limitation of Liability</h2><p>Text Wingman provides AI suggestions as-is. We are not responsible for any outcomes from using our suggestions in your conversations.</p></section>
      <section><h2>6. Contact</h2><p>Questions? Email us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p></section>
    </div>
  </div></main></MarketingShell>;
}
