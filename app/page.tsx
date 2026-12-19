import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Camera, Check, MessageCircle, Send, ShieldCheck, UserRound } from 'lucide-react';
import QuickReplyComposer from '@/components/QuickReplyComposer';
import HomeCourt from '@/components/HomeCourt';
import { HomeAccountLink } from '@/components/HomeAccountLink';
import { SITE_URL, SOCIAL_LINKS } from '@/lib/site';
import { PLAN_PRICES } from '@/lib/pricing';
import { FREE_REPLY_LIMIT } from '@/lib/usage-limits';
import styles from './homepage.module.css';

const faqs = [
  { question: 'What happens to a screenshot?', answer: 'We send the image and extracted text to OpenAI to understand the conversation. Saved threads and Coach sessions can include conversation text. You can crop the image or paste just the part you want help with.' },
  { question: 'Can I try it without signing up?', answer: `Yes. Paste a message and get one editable reply without an account or card. This one-time preview is shared with Coach and does not reset. Saving your conversation is free.` },
  { question: 'Does it send messages or connect to my inbox?', answer: 'No. Text Wingman only sees the text or screenshot you choose to share. You copy, edit and send the reply yourself. Remove names, phone numbers and anything private first.' },
  { question: 'Will it know what the other person means?', answer: 'It can suggest possibilities from the context you provide, not read minds. Replies are drafts, not guarantees of a response or a date.' },
  { question: 'How is this different from a general chatbot?', answer: 'Text Wingman puts the conversation, three Pro reply options, editing and saved threads in one focused texting workspace.' },
  { question: 'What happens when I create an account?', answer: 'A free account lets you keep the conversation and return when they answer. More generations require a pass or subscription.' },
  { question: 'What does Pro cost?', answer: `A Weekend Pass is $3.99 once for 72 hours from payment, with no renewal. Pro Monthly is ${PLAN_PRICES.monthly.displayAmount} per month. Pro Annual is ${PLAN_PRICES.annual.displayAmount} billed yearly. Review your selected plan before confirming in checkout.` },
];

const softwareSchema = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Text Wingman',
  applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', url: SITE_URL,
  description: 'Paste a text or upload a conversation screenshot. Edit and copy your first reply. Try free without an account or card.',
  offers: [
    { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: `${FREE_REPLY_LIMIT} one-time preview` },
    { '@type': 'Offer', price: '3.99', priceCurrency: 'USD', description: 'Weekend Pass: 72 hours, no renewal' },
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
          <p className={styles.heroCopy}>Stuck on what to say? Paste a text or screenshot. Get <strong>one free reply</strong> you can edit. No signup.</p>
          <div className={styles.heroActions}><a className={`${styles.button} ${styles.buttonLime}`} href="#studio">Try it free <ArrowUpRight size={17} /></a><a className={`${styles.button} ${styles.buttonOutline}`} href="#shows">See the shows <ArrowDownRight size={17} /></a></div>
          <div className={styles.trust}><span><Check size={15} /> {FREE_REPLY_LIMIT} one-time preview</span><span><Check size={15} /> 3 options with Pro</span><span><Check size={15} /> No signup to try</span></div>
        </div>
        <div id="studio" className={styles.studioFrame}><div className={styles.studio}><div className={styles.studioHead}><strong>THE REPLY STUDIO ✳</strong><span><i /> REAL AI, YOUR CALL</span></div><div id="reply-composer" className={styles.studioBody}><QuickReplyComposer embedded /></div></div></div>
      </div></section>
      <div className={styles.ticker}><div className={`${styles.wrap} ${styles.tickerRow}`}><span>NO MORE <b>OVERTHINKING</b></span><i>✳</i><span>YOUR VIBE. <b>YOUR WORDS.</b></span><i>✳</i><span>GET THE TEXT <b>RIGHT.</b></span><i>✳</i><span>YOUR TEXT. <b>ONE MOVE.</b></span></div></div>
      <aside id="iphone" className={styles.wrap} aria-labelledby="iphone-title">
        <div className={styles.iphone}>
          <div>
            <p className={styles.eyebrow}>Coming soon to iPhone</p>
            <h2 id="iphone-title">Text Wingman in your pocket.</h2>
            <p>Paste a text or add a screenshot. Get a reply that sounds like you.</p>
            <a href="#studio">Try it on the web now <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className={styles.phonePreview} aria-hidden="true">
            <span>so is this a date?</span>
            <span>I was hoping it was.</span>
          </div>
        </div>
      </aside>
      <section className={styles.section} id="shows"><div className={styles.wrap}>
        <div className={styles.sectionTop}><div><p className={styles.eyebrow}>01 / THE CULTURE</p><h2 className={styles.sectionTitle}>IT&apos;S NOT JUST AN APP.<br />IT&apos;S <em>A WHOLE CONVERSATION.</em></h2></div><p className={styles.sectionDesc}>The funniest texts, the toughest calls, the replies everyone has an opinion on. Welcome to the group chat.</p></div>
        <div className={styles.shows}>
          <article className={`${styles.show} ${styles.court}`}><div className={styles.showTop}><span>COMMUNITY VOTE</span><b>01</b></div><div className={`${styles.showArt} ${styles.abc}`} aria-hidden="true">A<span>/</span>B</div><h3>Wingman Court.</h3><p>Was that text a W or an L? You pick the winning reply.</p><Link className={styles.showLink} href="/court" aria-label="Explore Wingman Court cases"><ArrowDownRight /></Link></article>
          <article className={`${styles.show} ${styles.after}`}><div className={styles.showTop}><span>SHOW CONCEPT</span><b>02</b></div><div className={styles.showArt}><div className={styles.signal} aria-hidden="true">◉</div></div><h3>Wingman After Dark.</h3><p>Fictional dilemmas. An AI host. A show concept for the group chat.</p><Link className={styles.showLink} href="/after-dark" aria-label="Explore Wingman After Dark"><ArrowDownRight /></Link></article>
          <article className={`${styles.show} ${styles.dont}`}><div className={styles.showTop}><span>WRITTEN SERIES</span><b>03</b></div><div className={`${styles.showArt} ${styles.dontArt}`} aria-hidden="true">DON&apos;T<br />SEND<br />THAT.</div><h3>Don&apos;t Send That.</h3><p>Sometimes deleting the paragraph is the best decision you&apos;ll make.</p><Link className={styles.showLink} href="/dont-send-that" aria-label="Explore Don't Send That"><ArrowDownRight /></Link></article>
        </div>
        <HomeCourt />
      </div></section>
      <section className={`${styles.section} ${styles.how}`} id="how"><div className={styles.wrap}>
        <div className={styles.sectionTop}><div><p className={styles.eyebrow}>02 / HOW IT WORKS</p><h2 className={styles.sectionTitle}>THREE STEPS.<br />BACK TO <em>BEING YOU.</em></h2></div><p className={styles.sectionDesc}>No essays, no complicated prompts, no cheesy lines. Just a starting point when you need one.</p></div>
        <div className={styles.steps}>{[
          { n: '01 / DROP IT IN', title: 'Paste the text.', text: 'Enter the message you got or upload a screenshot. Remove names and private details first.', icon: <Camera /> },
          { n: '02 / FIND YOUR VIBE', title: 'Pick your energy.', text: 'Edit your draft to sound like you. With Pro, compare three different approaches.', icon: <MessageCircle /> },
          { n: '03 / MAKE YOUR MOVE', title: 'Copy. Send. Done.', text: 'You stay in control. Copy your reply and send it yourself in your messaging app.', icon: <Send /> },
        ].map(step => <article className={styles.step} key={step.n}><span>{step.n}</span><div className={styles.stepIcon}>{step.icon}</div><h3>{step.title}</h3><p>{step.text}</p></article>)}</div>
      </div></section>
      <section className={styles.section} id="pricing"><div className={`${styles.wrap} ${styles.pricing}`}><div><p className={styles.eyebrow}>03 / UPGRADE YOUR CONVERSATIONS</p><h2 className={styles.sectionTitle}>THE FREE VERSION HELPS.<br /><em>PRO STAYS READY.</em></h2><p className={styles.pricingText}>Just need help for a few days? Get 72 hours of Pro from payment, starting any day. No subscription. No renewal.</p><a href="/pricing?plan=weekend" className={`${styles.button} ${styles.buttonLime}`}>Weekend Pass · $3.99 once <ArrowUpRight size={16} /></a></div>
        <div className={styles.priceCard}><div className={styles.priceTop}><strong>TEXT WINGMAN PRO ✳</strong><span>FOR THE REGULARS</span></div><div className={styles.price}>{PLAN_PRICES.monthly.displayAmount}<small>/mo</small></div><p className={styles.priceCaption}>Billed monthly. Cancel renewal anytime.</p><ul>{['Unlimited replies and Coach Mode', 'Saved conversation history', 'Openers, decodes and follow-up ideas', 'You review and send every reply'].map(item => <li key={item}><Check size={14} /> {item}</li>)}</ul><Link href="/pricing?plan=monthly" className={styles.priceButton}>Explore Pro plans <ArrowRight size={17} /></Link><p className={styles.priceMini}>Annual plan available for {PLAN_PRICES.annual.displayAmount}/year. Review all terms before checkout.</p></div>
      </div></section>
      <section className={styles.faqSection}><div className={styles.wrap}><p className={styles.eyebrow}>04 / GOOD TO KNOW</p><h2 className={styles.faqTitle}>BEFORE YOU PASTE.</h2><div className={styles.faqList}>{faqs.map(faq => <details key={faq.question}><summary>{faq.question}<span>+</span></summary><p>{faq.answer}</p></details>)}</div></div></section>
    </main>
    <footer className={styles.footer}><div className={`${styles.wrap} ${styles.footerInner}`}><Brand /><nav aria-label="Footer navigation"><Link href="/features">Features</Link><Link href="/guides">Guides</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/contact">Contact</Link><Link href="/changelog">What&apos;s new</Link>{Object.entries(SOCIAL_LINKS).map(([name, href]) => <a key={name} href={href} target="_blank" rel="noopener noreferrer">{name}</a>)}</nav><small>© {new Date().getFullYear()} Text Wingman by Gula Labs.</small></div></footer>
    <div className={styles.accessNote}><ShieldCheck size={14} /> No inbox access <span>·</span> <UserRound size={14} /> You press send</div>
  </div>;
}
