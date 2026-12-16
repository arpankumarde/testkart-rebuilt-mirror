import React from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ClipboardCheck, FileText, Layers, Sparkles, Store, MonitorSmartphone, ExternalLink, Check, CalendarCheck, ChevronDown } from "lucide-react";
import { SEOHead } from "./SEOHead";
import { Button } from "./Button";
import { YEARLY_CATALOGUE, formatYearlyPrice } from "../helpers/yearlyTeacherCatalogue";
import { PLAN_LIMITS } from "../helpers/planLimits";
import styles from "./TeacherComparisonPage.module.css";

export type ComparisonConfig = {
  competitor: string;
  slug: string;
  title: string;
  description: string;
  heroLead: string;
  decision: string;
  intro: string;
  competitorFit: string;
  testkartFit: string;
  rows: [string, string, string][];
  questions: [string, string][];
  sources: [string, string][];
};

const ORIGIN = "https://testkart.in";
const REVIEW_DATE = "2026-12-24";
const FREE = YEARLY_CATALOGUE[0];
const BUSINESS = YEARLY_CATALOGUE[2];
const COMPETITORS = [{ name:"Classplus", slug:"classplus" }, { name:"Graphy", slug:"graphy" }, { name:"Learnyst", slug:"learnyst" }, { name:"TagMango", slug:"tagmango" }];
const products = [
  { title: "Mock tests & test series", text: "Build exam practice with bulk question upload, AI-assisted question creation and student performance insights.", path: "/sell/mock-test", icon: ClipboardCheck },
  { title: "Online courses", text: "Create structured video lessons and paid live classes for a consistent learning experience.", path: "/sell/courses", icon: BookOpen },
  { title: "Study notes & PDFs", text: "Publish original notes, question banks and other educational documents as standalone resources.", path: "/sell/study-notes-pdfs", icon: FileText },
  { title: "Course bundles", text: "Put complementary tests, lessons and notes into a single learning package at a price you set.", path: "/sell/bundles", icon: Layers },
];

export function TeacherComparisonPage({ config }: { config: ComparisonConfig }) {
  const name = config.competitor;
  const path = `/compare/${config.slug}-vs-testkart`;
  const url = ORIGIN + path;
  const commonFaq: [string, string][] = [
    [`How much does Testkart cost compared with ${name}?`, `Testkart's Free plan has no annual subscription fee and a ${FREE.fee}% marketplace fee. Starter costs ${formatYearlyPrice(YEARLY_CATALOGUE[1].price)} per year with a ${YEARLY_CATALOGUE[1].fee}% marketplace fee. Business costs ${formatYearlyPrice(BUSINESS.price)} per year with a ${BUSINESS.fee}% marketplace fee and ${BUSINESS.brandedFee}% fee on branded-channel sales. Verify ${name}'s current offer, transaction charges, applicable taxes and add-ons directly with its team before comparing total costs.`],
    ["What is included in the Free plan?", `The Free plan includes up to ${PLAN_LIMITS.Free.publish.testSeries} published items of each of four product types (test series, courses, study notes and bundles), ${FREE.storageGb} GB of storage, paid live classes and ${PLAN_LIMITS.Free.aiQuestionsPerDay} AI-generated questions per day. A ${FREE.fee}% marketplace fee applies to sales. Products must meet Testkart's publication requirements.`],
    [`Can I move my courses and tests from ${name} to Testkart?`, "You can upload or recreate materials you own or have permission to use, subject to the original platform's terms and Testkart's requirements. Automatic import of course files, learners, payment history or existing access is not promised. Ask our team about your migration needs before changing platforms."],
    ["Can I sell under my own academy name?", `The Business plan includes a branded website and mobile app. Its annual subscription is ${formatYearlyPrice(BUSINESS.price)} and its branded-channel fee is ${BUSINESS.brandedFee}%; marketplace sales are charged separately at ${BUSINESS.fee}%. Contact Testkart to confirm domain, app and launch details.`],
    ["Will listing my products guarantee student enrolments?", "No. Listing approved products gives them a place to be discovered by students on Testkart. Sales depend on the content, pricing, learner demand and your own marketing."],
  ];
  const faqs = [...config.questions, ...commonFaq];
  const schema = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", "@id": url, url, name: config.title, description: config.description, dateModified: REVIEW_DATE, inLanguage: "en-IN", publisher: { "@type": "Organization", name: "Testkart", url: ORIGIN } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: ORIGIN + "/" },
      { "@type": "ListItem", position: 2, name: name + " vs Testkart", item: url },
    ] },
    { "@type": "FAQPage", mainEntity: faqs.map(([q,a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ]};
  return <>
    <SEOHead title={config.title} description={config.description} url={url} appendSiteName={false} />
    <Helmet><script type="application/ld+json">{JSON.stringify(schema)}</script></Helmet>
    <main className={styles.page}>
      <div className={styles.hero}>
        <div className={styles.wrap}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/sell">For educators</Link><span aria-hidden="true">/</span><span aria-current="page">{name} vs Testkart</span>
          </nav>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <h1>{name} vs <span>Testkart</span></h1>
              <h2>Start selling your teaching content. Grow into your own brand.</h2>
              <p>{config.heroLead}</p>
              <div className={styles.actions}>
                <Button asChild size="lg"><Link to="/teacher/signup">Start with the Free plan <ArrowRight size={18} aria-hidden="true"/></Link></Button>
                <Button asChild size="lg" variant="outline"><Link to="/demo"><CalendarCheck size={17} aria-hidden="true"/> Book a demo</Link></Button>
              </div>
              <p className={styles.micro}>Free plan has no annual subscription fee. {FREE.fee}% marketplace fee applies to sales.</p>
              <nav className={styles.jump} aria-label="On this page"><a href="#comparison">Compare features</a><a href="#plans">View pricing</a><a href="#faqs">FAQs</a></nav>
            </div>
            <aside className={styles.heroPanel} aria-label="Testkart pricing at a glance">
              <div className={styles.panelTop}><span className={styles.panelIcon}><Store size={22} aria-hidden="true"/></span><span>Testkart Marketplace</span></div>
              <div className={styles.bigPrice}>{formatYearlyPrice(FREE.price)} <span>/ year</span></div>
              <p className={styles.panelCaption}>Start with the Free plan</p>
              <div className={styles.heroStats}><div><strong>{FREE.fee}%</strong><small>Marketplace fee</small></div><div><strong>{FREE.storageGb} GB</strong><small>Storage</small></div></div>
              <div className={styles.brandPanel}>
                <MonitorSmartphone size={26} aria-hidden="true"/>
                <div><strong>Ready for your own academy?</strong><p>Business · {formatYearlyPrice(BUSINESS.price)}/year</p><span>{BUSINESS.brandedFee}% branded website &amp; app fee · {BUSINESS.fee}% marketplace fee</span></div>
              </div>
              <Link to="/pricing" className={styles.panelLink}>View plan details <ArrowRight size={16} aria-hidden="true"/></Link>
            </aside>
          </div>
        </div>
      </div>
      <section className={styles.wrap + " " + styles.section} id="comparison">
        <header className={styles.sectionHeading}><h2>{config.decision}</h2><p>{config.intro}</p></header>
        <div className={styles.compare}>
          <table>
            <caption>Selected features and pricing models · based on publicly available product information reviewed 24 December 2026</caption>
            <colgroup><col className={styles.topicCol}/><col/><col className={styles.testkartCol}/></colgroup>
            <thead><tr><th scope="col">What to compare</th><th scope="col">{name}</th><th scope="col">Testkart</th></tr></thead>
            <tbody>{config.rows.map(([label,competitor,testkart]) => <tr key={label}><th scope="row">{label}</th><td><span className={styles.cellLabel} aria-hidden="true">{name}</span>{competitor}</td><td><span className={styles.cellLabel} aria-hidden="true">Testkart</span>{testkart}</td></tr>)}</tbody>
          </table>
        </div>
        <p className={styles.footnote}>This is a selected comparison, not a complete feature audit or a price quote. Product availability, fees, limits and offers may vary. <a href="#sources">See the official sources and comparison notes.</a></p>
        <div className={styles.fitGrid}>
          <article className={styles.fit}><h3>When {name} may suit you</h3><p>{config.competitorFit}</p></article>
          <article className={styles.fit + " " + styles.fitAccent}><h3>When Testkart may suit you</h3><p>{config.testkartFit}</p><Link className={styles.arrowLink} to="/teacher/signup">Explore Testkart for free <ArrowRight size={16} aria-hidden="true"/></Link></article>
        </div>
      </section>
      <section className={styles.tinted}>
        <div className={styles.wrap + " " + styles.section}>
          <header className={styles.sectionHeading}><h2>One teaching catalogue. Four ways to sell.</h2><p>Offer the materials your students actually use for exam preparation. Publish approved products together on your Testkart teaching profile.</p></header>
          <div className={styles.productGrid}>{products.map(({title,text,path,icon:Icon}) => <article className={styles.product} key={title}><span className={styles.productIcon}><Icon size={24} aria-hidden="true"/></span><h3>{title}</h3><p>{text}</p><Link className={styles.arrowLink} to={path}>Explore tools <ArrowRight size={15} aria-hidden="true"/></Link></article>)}</div>
          <div className={styles.aiCallout}><div className={styles.aiCopy}><Sparkles size={23} aria-hidden="true"/><div><h3>Spend more time teaching</h3><p>Generate questions by topic and difficulty with Testkart’s AI mock test generator, review the output, and use bulk question upload and test analytics to manage assessments. AI allowances depend on your plan.</p></div></div><Button asChild variant="outline"><Link to="/ai-mock-test-generator">Explore AI tools <ArrowRight size={16} aria-hidden="true"/></Link></Button></div>
        </div>
      </section>
      <section id="plans" className={styles.wrap + " " + styles.section}>
        <header className={styles.sectionHeading}><h2>Transparent Testkart pricing</h2><p>Start with the marketplace. Upgrade when your publishing needs or brand requirements change.</p></header>
        <div className={styles.planGrid}>{YEARLY_CATALOGUE.map(p => <article className={styles.plan + (p.tier === "Business" ? " " + styles.businessPlan : "")} key={p.tier}><h3>{p.tier}</h3><p className={styles.planDescription}>{p.description}</p><div className={styles.planPrice}>{formatYearlyPrice(p.price)}<span> / year</span></div>
          <div className={styles.fees}><div><small>Marketplace fee</small><strong>{p.fee}%</strong></div><div><small>Website &amp; app fee</small><strong>{p.brandedFee === null ? "—" : p.brandedFee + "%"}</strong>{p.brandedFee === null && <small>Not included</small>}</div></div>
          <ul className={styles.planList}>{p.features.map(f=><li key={f}><Check size={16} aria-hidden="true"/><span>{f}</span></li>)}</ul>
          <Button asChild variant={p.tier === "Business" ? "primary" : "outline"}><Link to={p.tier === "Free" ? "/teacher/signup" : p.tier === "Business" ? "/white-label" : "/pricing"}>{p.tier === "Free" ? "Start Free" : p.tier === "Business" ? "Explore your own app" : "View Starter plan"} <ArrowRight size={16} aria-hidden="true"/></Link></Button>
        </article>)}</div>
        <p className={styles.footnote}>Annual subscription fees and applicable sales-channel fees are separate. Product limits, plan availability, taxes and other applicable adjustments should be checked in the current plan terms. Marketplace listing does not guarantee sales. <Link to="/pricing">Full plan comparison.</Link></p>
      </section>
      <section className={styles.wrap + " " + styles.section + " " + styles.brandSection}>
        <div><h2>Build your own academy when you're ready.</h2><p>Testkart Business gives you a branded website and app, with courses, tests and study resources under your own identity. Confirm your domain and app setup with our team.</p><Button asChild variant="primary" size="lg"><Link to="/white-label">Explore branded website &amp; app <ArrowRight size={17} aria-hidden="true"/></Link></Button></div>
        <div className={styles.brandStats}><MonitorSmartphone size={36} aria-hidden="true"/><strong>{BUSINESS.brandedFee}%</strong><span>Fee on branded-channel sales</span><small>Business · {formatYearlyPrice(BUSINESS.price)}/year · {BUSINESS.fee}% fee on marketplace sales</small></div>
      </section>
      <section id="faqs" className={styles.wrap + " " + styles.section + " " + styles.faqSection}>
        <header className={styles.sectionHeading}><h2>Frequently asked questions</h2><p>Helpful things to check before choosing {name} or Testkart.</p></header>
        <div className={styles.faqList}>{faqs.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={18} aria-hidden="true"/></summary><p>{a}</p></details>)}</div>
      </section>
      <section className={styles.wrap + " " + styles.section + " " + styles.conversion}>
        <div><h2>See what Testkart can do for your teaching business.</h2><p>Explore the teacher dashboard, publish your first educational product and choose a plan that matches your needs.</p></div>
        <div className={styles.actions}><Button asChild size="lg"><Link to="/teacher/signup">Create a free teacher account <ArrowRight size={18} aria-hidden="true"/></Link></Button><Button variant="outline" asChild size="lg"><Link to="/demo">Book a demo</Link></Button></div>
      </section>
      <section className={styles.wrap + " " + styles.sourceSection} id="sources">
        <h2>Sources &amp; comparison notes</h2>
        <p>Prepared by Testkart, a provider featured in this comparison. Last reviewed 24 December 2026. Third-party features and price models are summarised from the provider's public materials; they are not an exhaustive product test or independent endorsement. Contact each provider directly for current quotes, package inclusions, market-specific terms, taxes and applicable fees.</p>
        <ul>{config.sources.map(([label,href])=><li key={href}><a href={href} target="_blank" rel="noopener noreferrer">{label} <ExternalLink size={13} aria-hidden="true"/></a></li>)}<li><Link to="/pricing">Testkart — current teacher pricing</Link></li><li><Link to="/white-label">Testkart — branded website and app</Link></li></ul>
        <p>Third-party brand names identify the respective platforms. Their trademarks belong to their respective owners. No affiliation, partnership or endorsement by {name} is implied.</p>
        <nav aria-label="Other platform comparisons" className={styles.related}><h3>Explore other comparisons</h3>{COMPETITORS.filter(c=>c.slug!==config.slug).map(c=><Link key={c.slug} to={`/compare/${c.slug}-vs-testkart`}>{c.name} vs Testkart <ArrowRight size={14} aria-hidden="true"/></Link>)}</nav>
      </section>
    </main>
  </>;
}