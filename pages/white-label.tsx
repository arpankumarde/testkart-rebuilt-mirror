import { AskTestkartAI } from "../components/AskTestkartAI";
import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Building2, ClipboardCheck, FileText, Globe2, GraduationCap, Layers3, MonitorSmartphone, Palette, Store, WalletCards, Package, Video } from "lucide-react";
import { Button } from "../components/Button";
import { SEOHead } from "../components/SEOHead";
import { WhiteLabelEnquiryForm } from "../components/WhiteLabelEnquiryForm";
import styles from "./white-label.module.css";

const hero = "/_cdn/static/58ca5ffe-0a10-4562-9b62-1ed74770e475.png";
const enquiry = "#white-label-request";

const features = [
  { icon: Palette, title: "Your brand, everywhere", text: "Give learners a familiar experience with your academy name and logo on your own learning platform." },
  { icon: Globe2, title: "Your own website and domain", text: "Direct students to your own branded online store instead of a marketplace listing." },
  { icon: MonitorSmartphone, title: "A branded mobile app", text: "Bring your learning content to students on mobile under your academy’s identity. Discuss app availability with our team." },
  { icon: Store, title: "Your own content storefront", text: "Showcase your courses, mock tests and study notes together so students can discover your materials in one place." },
  { icon: Layers3, title: "Connected with Testkart", text: "Bring the teaching, content, assessment and management tools you see on Testkart into a branded experience." },
  { icon: WalletCards, title: "Familiar earnings workflow", text: "Track your sales and use the existing Testkart earnings and payout process, subject to your agreed terms." },
];

const products = [
  { icon: BookOpen, title: "Online courses", text: "Publish structured educational courses.", to: "/sell/courses" },
  { icon: ClipboardCheck, title: "Mock tests", text: "Offer exam practice and test series.", to: "/sell/mock-test" },
  { icon: FileText, title: "Study notes", text: "Sell PDFs and digital learning resources.", to: "/sell/study-notes-pdfs" },
  { icon: Package, title: "Course bundles", text: "Bring complementary learning materials together.", to: "/sell/bundles" },
  { icon: Video, title: "Live teaching", text: "Connect with students through live learning.", to: "/course/live" },
  { icon: ClipboardCheck, title: "Live mock tests", text: "Organize scheduled educational assessments.", to: "/sell/host-live-exam" },
];

const faq = [
  { q: "What is a white-label education platform?", a: "A white-label platform lets teachers and coaching institutes offer learning content through a branded website and app using underlying education technology from a provider such as Testkart." },
  { q: "Can I use my own academy name, logo and domain?", a: "Yes. Your academy branding and domain are central to the white-label offering. Our team will discuss your branding requirements and domain setup during your enquiry." },
  { q: "What can I sell on my branded platform?", a: "The white-label offering brings Testkart’s educational features together under your brand, from courses and mock tests to study notes, bundles and live learning. Our team will confirm configuration and availability for your setup." },
  { q: "Can I use my existing Testkart content?", a: "The white-label offering is designed to work with the materials you manage on Testkart. Our team can review your catalogue and confirm the setup and content availability." },
  { q: "How much does a white-label platform cost?", a: "The Business plan costs ₹19,990 per year and includes a branded website and mobile app, with a 10% fee on branded-channel sales and a 20% marketplace fee. The Free and Starter plans do not include this benefit. Contact our team for setup details." },
  { q: "How do I get started?", a: "Complete the white-label request form on this page with your academy details, preferred domain and requirements. Our team will discuss your requirements and next steps." },
];

export default function WhiteLabelPage() {
  return (
    <main className={styles.page}>
      <SEOHead title="White Label Education Website & App for Teachers" description="Launch your own branded education website and app with Testkart. Explore features for coaching institutes and educators, under your own logo and domain." url="/white-label" image={"https://testkart.in" + hero} imageAlt="Illustration of a branded education website and mobile app" />
      <section className={styles.hero}>
        <div className={styles.wrap + " " + styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.kicker}>Testkart White-Label Platform</p>
            <h1>Everything you see on Testkart.<br/> <em>Under your own brand.</em></h1>
            <p className={styles.lead}>All the educational features you see on Testkart, now under your own logo, name and domain. Build your academy’s website and app, powered by Testkart.</p>
            <div className={styles.actions}>
              <Button asChild size="lg" className={styles.primary}><a href={enquiry}>Request a demo <ArrowRight size={19} aria-hidden="true"/></a></Button>
              <Button asChild variant="outline" size="lg" className={styles.secondary}><a href="#features">Explore features</a></Button>
            </div>
            <p className={styles.audience}>For independent educators, coaching institutes and education businesses.</p>
          </div>
          <figure className={styles.heroVisual}>
            <img src={hero} alt="Laptop and phone displaying a concept for an online academy with its own branding." width={1024} height={768} fetchPriority="high" />
            <figcaption>Illustrative branded learning experience</figcaption>
          </figure>
        </div>
      </section>
      <section className={styles.stripe} aria-label="White-label benefits">
        <div className={styles.wrap + " " + styles.stripeGrid}>
          <div><Palette aria-hidden="true"/><span><strong>Your brand</strong><small>Name and logo</small></span></div>
          <div><Globe2 aria-hidden="true"/><span><strong>Your domain</strong><small>Dedicated website</small></span></div>
          <div><MonitorSmartphone aria-hidden="true"/><span><strong>Your app</strong><small>Branded learning experience</small></span></div>
        </div>
      </section>
      <section className={styles.wrap + " " + styles.section} id="features">
        <header className={styles.heading}><h2>The Testkart experience. Your identity.</h2><p>From creating content and managing learners to selling learning materials, put your academy’s brand at the centre of the experience.</p></header>
        <div className={styles.featureGrid}>
          {features.map(({icon: Icon, title, text}) => <article className={styles.feature} key={title}><div className={styles.icon}><Icon size={24} aria-hidden="true"/></div><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </section>
      <section className={styles.tint}>
        <div className={styles.wrap + " " + styles.section}>
          <header className={styles.heading}><h2>All your teaching and learning tools.</h2><p>Give your students one place to explore your educational catalogue.</p></header>
          <div className={styles.productGrid}>
            {products.map(({icon: Icon, title, text, to}) => <article className={styles.product} key={title}><Icon size={29} aria-hidden="true"/><h3>{title}</h3><p>{text}</p><Link to={to}>Explore Testkart tools <ArrowRight size={15} aria-hidden="true"/></Link></article>)}
          </div>
        </div>
      </section>
      <section className={styles.wrap + " " + styles.section + " " + styles.split}>
        <div><h2>Built for the way you teach.</h2><p className={styles.body}>Whether you teach independently or manage an institute, an own-brand learning platform gives students a consistent place to find your content.</p><div className={styles.audienceList}><div><GraduationCap/><span><strong>Independent teachers</strong><small>Develop a recognizable online teaching brand.</small></span></div><div><Building2/><span><strong>Coaching institutes</strong><small>Bring batches and learning resources under one academy identity.</small></span></div></div></div>
        <div className={styles.steps}><h3>How to get started</h3><ol><li><strong>Tell us about your academy</strong><p>Share your content types, branding and platform requirements.</p></li><li><strong>Discuss your setup</strong><p>Review supported features, domain, app options and commercial terms with our team.</p></li><li><strong>Prepare your branded launch</strong><p>Confirm the setup and plan how to introduce your students to your platform.</p></li></ol><Button asChild className={styles.primary}><a href={enquiry}>Talk to our team <ArrowRight size={16} aria-hidden="true"/></a></Button></div>
      </section>
      <AskTestkartAI page="/white-label" />
      <section className={styles.tint}>
        <div className={styles.wrap + " " + styles.section + " " + styles.faqGrid}>
          <div><h2>Frequently asked questions</h2><p className={styles.body}>Have a specific requirement? <a href={enquiry}>Contact our team.</a></p></div>
          <div className={styles.faq}>{faq.map(({q,a}) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>
      <section id="white-label-request" className={styles.wrap + " " + styles.section + " " + styles.enquiry}><div><h2>Make Testkart your own.</h2><p className={styles.body}>Share your academy details and requirements. Our team will discuss the white-label platform, available features, setup and pricing with you.</p></div><WhiteLabelEnquiryForm/></section>
    </main>
  );
}

