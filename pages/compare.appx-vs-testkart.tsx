import React from "react";
import { TeacherComparisonPage, type ComparisonConfig } from "../components/TeacherComparisonPage";
import { YEARLY_CATALOGUE, formatYearlyPrice } from "../helpers/yearlyTeacherCatalogue";

const [free, starter, business] = YEARLY_CATALOGUE;

const config: ComparisonConfig = {
  competitor: "AppX",
  slug: "appx",
  title: "AppX vs Testkart: Pricing, Features & Alternatives",
  description: "Compare AppX and Testkart for coaching institutes, courses, mock tests and branded apps. Explore Testkart's free marketplace and annual Business plan.",
  reviewDate: "2026-12-26",
  heroLead: "Looking for an AppX alternative for your coaching institute? Start selling mock tests, courses and study materials on Testkart's education marketplace, then launch your own branded website and app when you're ready.",
  decision: "AppX or Testkart: which fits your teaching business?",
  intro: "AppX promotes branded digital platforms for educators and creators. Testkart is built around an education marketplace with an optional branded website and app. Compare how each approach fits your audience, teaching catalogue, budget and growth plans.",
  competitorFit: "Consider AppX if your priority is a branded creator platform with courses, webinars, memberships or community offerings. Its public materials also describe mobile and desktop apps, streaming and content protection. Confirm the relevant package and supported devices with AppX.",
  testkartFit: "Choose Testkart if you teach competitive or school exams and want one catalogue for mock tests, courses, notes and bundles, a marketplace where students can discover approved content, and an annual plan for your own branded academy when you need it.",
  rows: [
    ["Business model", "Branded websites and apps for educators and creators.", "Education marketplace on every plan, plus a branded website and mobile app on Business."],
    ["Getting started", "AppX promotes a free demo; request current package and onboarding terms.", `Free plan: ${formatYearlyPrice(free.price)} annual subscription and ${free.fee}% marketplace fee on sales.`],
    ["Courses and live teaching", "Online course creation, webinars and live streaming are advertised.", "Recorded courses and paid live classes on all plans; free Zoom classes on Business."],
    ["Mock tests and exam preparation", "E-books and test series are listed among creator offerings.", "Exam-focused mock tests, test series, bulk question upload, AI-assisted question creation and performance analytics."],
    ["Study resources and bundles", "E-books and other digital products are advertised.", "Sell study notes, PDFs, test series, courses and combined course bundles together."],
    ["Pricing and sales fees", "Request a current quote including setup, recurring fees, transaction charges and add-ons.", `Starter: ${formatYearlyPrice(starter.price)}/year, ${starter.fee}% marketplace fee. Business: ${formatYearlyPrice(business.price)}/year, ${business.fee}% marketplace fee and ${business.brandedFee}% branded-channel fee.`],
    ["Branded website and app", "AppX promotes websites and mobile apps; confirm the exact platforms, domain arrangements and package.", "Business includes a branded website and mobile app; confirm app and domain setup with Testkart."],
    ["Content protection", "AppX advertises DRM security; confirm the scope of protection and package.", "Business includes video DRM protection. Teachers can manage download permissions for supported PDFs."],
    ["Storage and publishing", "Ask AppX about upload allowances, publishing limits and storage costs for your package.", `${free.storageGb} GB, ${starter.storageGb} GB or ${business.storageGb} GB by plan; paid plans include unlimited product publishing.`],
  ],
  questions: [
    ["Is Testkart an AppX alternative for coaching institutes?", "Yes. Testkart offers exam preparation tools, a marketplace and an optional branded website and app. AppX also offers branded creator technology, so compare both platforms based on your teaching workflows and required features."],
    ["Can I start selling without buying a branded app?", "Yes. Testkart's Free plan lets you publish approved educational products on its marketplace without an annual subscription. The marketplace fee applies when you make a sale."],
    ["Can I have my own branded website and still sell on Testkart?", `Yes. Business includes a branded website and mobile app as well as marketplace selling. The standard branded-channel fee is ${business.brandedFee}%, while the marketplace fee is ${business.fee}%.`],
    ["How should I compare AppX pricing with Testkart?", "Ask for the full cost of website and app setup, annual renewals, sales charges, storage, content protection and any optional services. Compare those terms against Testkart's published annual plans and the channels through which you expect to sell."],
  ],
  sources: [
    ["AppX product overview", "https://www.appx.co.in/"],
    ["AppX courses", "https://www.appx.co.in/features/courses/"],
  ],
};

export default function ComparisonPage() { return <TeacherComparisonPage config={config} />; }