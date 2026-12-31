import Link from 'next/link';
import { IPhoneSignup, StoryFilms } from '@/components/HomeLaunch';
import { ArrowRight, ArrowUpRight, Camera, Check, MessageCircle, Send, ShieldCheck, UserRound } from 'lucide-react';
import QuickReplyComposer from '@/components/QuickReplyComposer';
import HomeCourt from '@/components/HomeCourt';
import { HomeAccountLink } from '@/components/HomeAccountLink';
import { SITE_URL, SOCIAL_LINKS } from '@/lib/site';
import { PLAN_PRICES } from '@/lib/pricing';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import styles from './homepage.module.css';

const faqs = [
  { question: 'What happens to a screenshot?', answer: 'We send the image and extracted text to OpenAI to understand the conversation. Saved threads and Coach sessions can include conversation text. You can crop the image or paste just the part you want help with.' },
  { question: 'Can I try it without signing up?', answer: `Yes. Paste a message and get ${FREE_REPLY_LIMIT} free replies a day without an account or card. Saving your conversation is free.` },
  { question: 'Does it send messages or connect to my inbox?', answer: 'No. Text Wingman only sees the text or screenshot you choose to share. You copy, edit and send the reply yourself. Remove names, phone numbers and anything private first.' },
  { question: 'Will it know what the other person means?', answer: 'It can suggest possibilities from the context you provide, not read minds. Replies are drafts, not guarantees of a response or a date.' },
  { question: 'Why use Text Wingman instead of ChatGPT?', answer: "Start with the text, not a prompt. Pick who you're talking to, edit the draft in your own words, and copy it. Pro gives you three angles to compare, and saved threads let you pick up where you left off." },
  { question: 'What happens when I create an account?', answer: 'A free account lets you keep the conversation and return when they answer. More generations require a pass or subscription.' },
  { question: 'What does Pro cost?', answer: `A 7-day pass is ${PLAN_PRICES.pass7.displayAmount} one-time. Pro Monthly is ${PLAN_PRICES.monthly.displayAmount}/month (your first month is $6.49 with code FIRSTMONTH). Pro Annual is ${PLAN_PRICES.annual.displayAmount}/year. You review the plan before confirming in checkout.` },
];

const softwareSchema = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Text Wingman',
  applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', url: SITE_URL,
  description: 'Paste a text or upload a conversation screenshot. Edit and copy your first reply. Try free without an account or card.',
  offers: [
    { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: `${FREE_REPLY_LIMIT} free tries a day — your top reply is free, unlock all 3 with Pro` },
    { '@type': 'Offer', price: '4.99', priceCurrency: 'USD', description: '7-day pass: one week of Pro, no renewal' },
    { '@type': 'Offer', price: String(PLAN_PRICES.monthly.amount), priceCurrency: 'USD', description: 'Pro billed monthly' },
    { '@type': 'Offer', price: String(PLAN_PRICES.annual.amount), priceCurrency: 'USD', description: 'Pro billed annually' },
  ],
};

function Brand() {
  return <Link className={styles.brand} href="/" aria-label="Text Wingman home"><span className={styles.brandIcon}><Send size={19} strokeWidth={2.4} /></span><span>text<strong>wingman</strong><small>.app</small></span></Link>;
}

const nav = <><a href="#studio">The tool</a><a href="#shows">The shows</a><a href="#how">How it works</a><a href="#pricing">Pricing</a><Link href="/guides">Guides</Link></>;

export default function HomePage() {
  return <div className={styles.home} id="top">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareSchema) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(faq => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })) }) }} />
    <a className={styles.skip} href="#studio">Skip to the reply tool</a>
    <header className={styles.header}><div className={`${styles.wrap} ${styles.nav}`}>
      <Brand /><nav className={styles.navLinks} aria-label="Main navigation">{nav}</nav>
      <div className={styles.navActions}><HomeAccountLink className={styles.signIn} /><a className={`${styles.button} ${styles.buttonLime} ${styles.navButton}`} href="#studio">Try it free <ArrowUpRight size={15} /></a></div>
      <details className={styles.mobileNav}><summary aria-label="Open navigation">Menu <span>☰</span></summary><nav aria-label="Mobile navigation">{nav}<HomeAccountLink /></nav></details>
    </div></header>
    <main>
      <section className={styles.hero}><div className={`${styles.wrap} ${styles.heroGrid}`}>
        <div className={styles.heroIntro}><div className={styles.tag}><span /> NOT SURE WHAT TO SAY?</div>
          <h1 className={styles.heroTitle}>SAY LESS.<br /><em>TEXT</em> <span>BETTER.</span></h1>
          <p className={styles.heroCopy}>Caught staring at that message? Drop it in. Your top reply is free; unlock all 3 with Pro. <strong>{FREE_REPLY_LIMIT} free tries a day, no signup.</strong></p>
          <div className={styles.heroActions}><a className={`${styles.button} ${styles.buttonLime}`} href="#studio">Try it free <ArrowUpRight size={17} /></a><Link className={`${styles.button} ${styles.passPill}`} href="/pricing?plan=pass7&start=1&src=hero">7-Day Pass · {PLAN_PRICES.pass7.displayAmount}</Link></div>
          <div className={styles.trust}><span><Check size={15} /> {FREE_REPLY_LIMIT} free tries a day</span><span><Check size={15} /> Unlock all 3 with Pro</span><span><Check size={15} /> No signup to try</span></div>
        </div>
        <div id="studio" className={styles.studioFrame}><div className={styles.studio}><div className={styles.studioHead}><strong>THE REPLY STUDIO ✳</strong><span><i /> REAL AI, YOUR CALL</span></div><div id="reply-composer" className={styles.studioBody}><QuickReplyComposer embedded /></div></div>
          <aside className={styles.passStrip} aria-label="7-Day Pass">
            <div>
              <strong>Unlock unlimited replies for 7 days.</strong>
              <p>{PLAN_PRICES.pass7.displayAmount} once. Help you through this conversation. No automatic renewal.</p>
            </div>
            <Link href="/pricing?plan=pass7&start=1&src=studio">Get 7-Day Pass <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </aside>
        </div>
      </div></section>
      <div className={styles.ticker}><div className={`${styles.wrap} ${styles.tickerRow}`}><span>NO MORE <b>OVERTHINKING</b></span><i>✳</i><span>YOUR VIBE. <b>YOUR WORDS.</b></span><i>✳</i><span>GET THE TEXT <b>RIGHT.</b></span><i>✳</i><span>YOUR TEXT. <b>ONE MOVE.</b></span></div></div>
      <section className={styles.wrap} aria-label="Example rewrite">
        <div className="my-8 rounded-3xl border border-white/15 bg-white/5 p-6">
          <p className={styles.eyebrow}>EXAMPLE / AFTER A FIRST DATE</p>
          <h2 className="my-4 text-2xl font-bold">&quot;I probably blew it tonight.&quot;</h2>
          <p className="text-white/70">First draft: &quot;Nah, you&apos;re good.&quot;</p>
          <p className="mt-2 text-xl font-bold text-[#d0a7ff]">&quot;I was hoping for a second date actually.&quot;</p>
          <p className="my-3 text-white/80">If you want to see them again, say that. It answers the question they&apos;re afraid to ask.</p>
          <a className="inline-flex min-h-11 items-center font-bold underline underline-offset-4" href="#studio">Try your own text</a>
        </div>
      </section>
      <details className={styles.wrap}><summary className="cursor-pointer py-4 font-bold">Coming to iPhone · Join the waitlist</summary>
      <aside id="iphone" className={styles.wrap} aria-labelledby="iphone-title">
        <div className={styles.iphone}>
          <div>
            <p className={styles.eyebrow}>Coming soon to iPhone</p>
            <h2 id="iphone-title">Text Wingman in your pocket.</h2>
            <p>Paste a text or add a screenshot. Get a reply that sounds like you.</p>
            <IPhoneSignup />
            <a href="#studio">Try it on the web now <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className={styles.phonePreview} aria-hidden="true">
            <span>so is this a date?</span>
            <span>I was hoping it was.</span>
          </div>
        </div>
      </aside>
      </details>
      <section className={styles.section} id="shows"><div className={styles.wrap}>
        <div className={styles.sectionTop}><div><p className={styles.eyebrow}>01 / SHORT FILMS</p><h2 className={styles.sectionTitle}>THE TEXT <em>BEFORE.</em></h2></div><p className={styles.sectionDesc}>Three AI dramatizations about finding the words. All under 30 seconds.</p></div>
        <StoryFilms />
        <div className="my-6 text-center"><a href="#studio" className={`${styles.button} ${styles.buttonLime}`}>Try your own text <ArrowUpRight size={17} /></a></div>
        <details className="border-t border-white/20">
          <summary className="cursor-pointer py-5 font-bold">COMMUNITY VOTE / Wingman Court and more shows</summary>
          <nav aria-label="More shows" className="flex flex-wrap gap-6 underline">
            <Link href="/court">Wingman Court</Link>
            <Link href="/after-dark">After Dark (concept)</Link>
            <Link href="/dont-send-that">Don&apos;t Send That</Link>
          </nav>
          <HomeCourt />
        </details>
      </div></section>
      <section className={`${styles.section} ${styles.how}`} id="how"><div className={styles.wrap}>
        <div className={styles.sectionTop}><div><p className={styles.eyebrow}>02 / HOW IT WORKS</p><h2 className={styles.sectionTitle}>THREE STEPS.<br />BACK TO <em>BEING YOU.</em></h2></div><p className={styles.sectionDesc}>No essays, no complicated prompts, no cheesy lines. Just a starting point when you need one.</p></div>
        <div className={styles.steps}>{[
          { n: '01 / DROP IT IN', title: 'Paste the text.', text: 'Enter the message you got or upload a screenshot. Remove names and private details first.', icon: <Camera /> },
          { n: '02 / FIND YOUR VIBE', title: 'Pick your energy.', text: 'Edit your draft to sound like you. With Pro, compare three different approaches.', icon: <MessageCircle /> },
          { n: '03 / MAKE YOUR MOVE', title: 'Copy. Send. Done.', text: 'You stay in control. Copy your reply and send it yourself in your messaging app.', icon: <Send /> },
        ].map(step => <article className={styles.step} key={step.n}><span>{step.n}</span><div className={styles.stepIcon}>{step.icon}</div><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
      </div></section>
      <section className={styles.section} id="pricing"><div className={`${styles.wrap} ${styles.pricing}`}><div><p className={styles.eyebrow}>03 / UPGRADE YOUR CONVERSATIONS</p><h2 className={styles.sectionTitle}>THE FREE VERSION HELPS.<br /><em>PRO STAYS READY.</em></h2><p className={styles.pricingText}>Just need help for one conversation? Try a 7-day pass for {PLAN_PRICES.pass7.displayAmount}, no subscription.</p><Link href="/pricing?plan=pass7&start=1&src=pricing" className={`${styles.button} ${styles.buttonLime}`}>7-Day Pass · {PLAN_PRICES.pass7.displayAmount} once <ArrowUpRight size={16} /></Link></div>
        <div className={styles.priceCard}><div className={styles.priceTop}><strong>TEXT WINGMAN PRO ✳</strong><span>FOR THE REGULARS</span></div><div className={styles.price}>{PLAN_PRICES.monthly.displayAmount}<small>/mo</small></div><p className={styles.priceCaption}>Launch offer: first month $6.49 with code FIRSTMONTH.</p><ul>{['Unlimited replies and Coach Mode', 'Saved conversation history', 'Openers, decodes and follow-up ideas', 'You review and send every reply'].map(item => <li key={item}><Check size={14} /> {item}</li>)}</ul><Link href="/pricing?plan=monthly" className={styles.priceButton}>Explore Pro plans <ArrowRight size={17} /></Link><p className={styles.priceMini}>Annual plan available for {PLAN_PRICES.annual.displayAmount}/year. Review all terms before checkout.</p></div>
      </div></section>
      <section className={styles.faqSection}><div className={styles.wrap}><p className={styles.eyebrow}>04 / GOOD TO KNOW</p><h2 className={styles.faqTitle}>BEFORE YOU PASTE.</h2><div className={styles.faqList}>{faqs.map(faq => <details key={faq.question}><summary>{faq.question}<span>+</span></summary><p>{faq.answer}</p></details>)}</div></div></section>
    </main>
    <footer className={styles.footer}><div className={`${styles.wrap} ${styles.footerInner}`}><Brand /><nav aria-label="Footer navigation"><Link href="/features">Features</Link><Link href="/guides">Guides</Link><Link href="/cooked">Am I Cooked?</Link><Link href="/dry-text-score">Dry Text Analyzer</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/contact">Contact</Link><Link href="/changelog">What&apos;s new</Link>{Object.entries(SOCIAL_LINKS).map(([name, href]) => <a key={name} href={href} target="_blank" rel="noopener noreferrer">{name}</a>)}</nav><small>© {new Date().getFullYear()} Text Wingman by Gula Labs.</small></div></footer>
    <div className={styles.accessNote}><ShieldCheck size={14} /> No inbox access <span>·</span> <UserRound size={14} /> You press send</div>
  </div>;
}
