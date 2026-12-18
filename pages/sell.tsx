import { AskTestkartAI } from "../components/AskTestkartAI";
import React from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import { ArrowRight, Check, ClipboardCheck, FileText, MessageCircleQuestion, MonitorPlay, Package, Radio } from "lucide-react";
import { SEOHead } from "../components/SEOHead";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../components/Accordion";
import { SellLandingHero } from "../components/SellLandingHero";
import { SellLandingTestimonials } from "../components/SellLandingTestimonials";
import { SellDemoButton, SellStartLink, TEACHER_SIGNUP_PATH } from "../components/SellLandingCta";
import { WhatsAppBubble } from "../components/WhatsAppBubble";
import { DEFAULT_TEACHER_PLATFORM_FEE } from "../helpers/teacherPlatformFeeDefault";
import { PLAN_LIMITS } from "../helpers/planLimits";
import { YEARLY_CATALOGUE } from "../helpers/yearlyTeacherCatalogue";
import styles from "./sell.module.css";

const PAGE_TITLE = "Sell Mock Tests, Online Courses & Study Notes";
const formats = [
  {title:"Mock tests and test series", href:"/sell/mock-test", Icon:ClipboardCheck},
  {title:"Online courses", href:"/sell/courses", Icon:MonitorPlay},
  {title:"Study notes and PDFs", href:"/sell/study-notes-pdfs", Icon:FileText},
  {title:"Product bundles", href:"/sell/bundles", Icon:Package},
  {title:"Live exams", href:"/sell/host-live-exam", Icon:Radio},
];
const free = PLAN_LIMITS.Free;
const benefits = [
  `Publish up to ${free.publish.testSeries} test series, ${free.publish.course} courses, ${free.publish.studyNote} study notes and ${free.publish.bundle} bundles`,
  "Public teacher profile and marketplace listings",
  `${YEARLY_CATALOGUE[0].storageGb} GB of storage`,
  "Paid live classes",
  "Bulk question uploads",
  `${free.aiQuestionsPerDay} AI questions per day`,
  "Variable pricing and product expiry",
  "Sales and student analytics",
  "MCP access",
  "Email support",
];
const PAGE_DESCRIPTION = "Sell mock tests, online courses and PDF notes on Testkart. Reach students preparing for exams, set your prices and track sales. Start free or book a demo.";

const FAQS = [
  {
    q: "Can I sell on Testkart without my own website?",
    a: "Yes. Students can discover your products in the Testkart marketplace. You also get a public teacher profile you can share with your students.",
  },
  {
    q: "How much does Testkart charge per sale?",
    a: `On the Free plan, the marketplace fee is ${DEFAULT_TEACHER_PLATFORM_FEE}%. On a ₹100 sale, your share is ₹${100 - DEFAULT_TEACHER_PLATFORM_FEE} before refunds and other adjustments.`,
  },
  {
    q: "Who sets the price of my courses and tests?",
    a: "You set the price in your teacher dashboard. Submit your product for review. Once approved, it appears in the marketplace.",
  },
  {
    q: "How do I get paid?",
    a: "Students pay through Testkart. You can track each sale in Earnings and request a withdrawal to your verified bank account once a day, starting at ₹100. Live test earnings appear after the test ends.",
  },
];

const SellPage: React.FC = () => {
  const [pastHero, setPastHero] = React.useState(false);
  React.useEffect(() => {
    const actions = document.getElementById("sell-hero-actions");
    if (!actions || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastHero(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(actions);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <SEOHead
        title={PAGE_TITLE}
        description={PAGE_DESCRIPTION}
        url="https://testkart.in/sell"
      />

      <Helmet>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebPage",
                "@id": "https://testkart.in/sell",
                url: "https://testkart.in/sell",
                name: PAGE_TITLE,
                description: PAGE_DESCRIPTION,
              },
              {
                "@type": "Service",
                "@id": "https://testkart.in/sell#service",
                name: "Testkart Marketplace for Teachers",
                provider: {
                  "@type": "Organization",
                  name: "Testkart",
                  url: "https://testkart.in",
                },
                description: PAGE_DESCRIPTION,
              },
              {
                "@type": "BreadcrumbList",
                itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "Home",
                    item: "https://testkart.in",
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: "Sell",
                    item: "https://testkart.in/sell",
                  },
                ],
              },
              {
                "@type": "FAQPage",
                mainEntity: FAQS.map(({ q, a }) => ({
                  "@type": "Question",
                  name: q,
                  acceptedAnswer: { "@type": "Answer", text: a },
                })),
              },
            ],
          })}
        </script>
      </Helmet>

      <div className={styles.page}>
        <SellLandingHero />
        <section className={styles.catalog} aria-labelledby="sell-formats">
          <div className={styles.catalogInner}>
            <div>
              <h2 id="sell-formats">What will you sell first?</h2>
              <p>Start with material you already teach. Add a product, set your price and submit it for review. Once approved, students can find it in the marketplace or buy it through your profile link.</p>
              <Link className={styles.browse} to="/mock-test">Browse the marketplace <ArrowRight size={17} aria-hidden /></Link>
            </div>
            <nav aria-label="Selling guides">
              {formats.map(({title,href,Icon})=>(
                <Link key={href} to={href}>
                  <span><Icon size={20} aria-hidden /></span>{title}<ArrowRight size={18} aria-hidden />
                </Link>
              ))}
            </nav>
          </div>
        </section>

        <section id="free-plan" className={styles.free} aria-labelledby="free-title">
          <div className={styles.offer}>
            <div className={styles.intro}>
              <h2 id="free-title">Free plan</h2>
              <strong>₹0</strong>
              <p>No setup or subscription fees.</p>
              <SellStartLink>Start selling for free</SellStartLink>
            </div>
            <div className={styles.included}>
              <h3>What’s included</h3>
              <ul>{benefits.map(item=><li key={item}><Check size={17} strokeWidth={3} aria-hidden />{item}</li>)}</ul>
              <Link to="/pricing" className={styles.pricing}>Check complete pricing <ArrowRight size={18} aria-hidden /></Link>
            </div>
          </div>
        </section>
        <SellLandingTestimonials title="How teachers use Testkart" eyebrow="" lead="" />

        <AskTestkartAI page="/sell" />
        <section className={styles.faqSection} aria-labelledby="sell-faq-title">
          <div className={styles.faqLayout}>
            <h2 id="sell-faq-title">Questions teachers ask</h2>
            <Accordion type="single" collapsible className={styles.faqList}>
              {FAQS.map(({ q, a }, index) => (
                <AccordionItem
                  key={q}
                  value={`faq-${index}`}
                  className={styles.faqItem}
                >
                  <AccordionTrigger className={styles.faqTrigger}>
                    {q}
                  </AccordionTrigger>
                  <AccordionContent className={styles.faqAnswer}>
                    {a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            <div className={styles.helpCard}>
              <MessageCircleQuestion size={24} aria-hidden="true" />
              <p><strong>Still have questions?</strong>See how to list your first product in a 15-minute demo.</p>
              <SellDemoButton>Book a demo</SellDemoButton>
            </div>
          </div>
        </section>


        {pastHero && (
          <div className={styles.mobileBar}>
            <SellDemoButton className={styles.mobileDemo}>Book a demo</SellDemoButton>
            <Link to={TEACHER_SIGNUP_PATH} className={styles.mobileBarBtn}>Start free</Link>
          </div>
        )}
        <WhatsAppBubble />
      </div>
    </>
  );
};

export default SellPage;