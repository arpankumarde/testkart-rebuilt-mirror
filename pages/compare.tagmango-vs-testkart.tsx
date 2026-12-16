import React from "react";
import { TeacherComparisonPage, type ComparisonConfig } from "../components/TeacherComparisonPage";

const config: ComparisonConfig = {
  "competitor": "TagMango",
  "slug": "tagmango",
  "title": "TagMango vs Testkart: Pricing, Features & Alternatives",
  "description": "Compare TagMango and Testkart for courses, coaching and exam preparation. Explore Testkart's test series, study notes marketplace and branded app plans.",
  "heroLead": "Looking for a TagMango alternative for teaching and competitive exam preparation? Bring mock tests, courses, study notes and bundled resources together on Testkart, with a Free marketplace plan and a Business option for a branded website and app.",
  "decision": "Community-led coaching or an exam-focused teaching catalogue?",
  "intro": "TagMango promotes a broad creator and coaching platform with community, courses, workshops and coaching tools. Testkart focuses on educational products, assessment workflows and the discovery of approved teacher content via an exam preparation marketplace.",
  "competitorFit": "Consider TagMango if community interaction, creator workshops, coaching programmes and its marketing or community tools are key requirements. Its published pricing includes a basic option without a fixed fee alongside paid tiers.",
  "testkartFit": "Consider Testkart if the core of your offering is school or competitive exam prep, you want to sell test series and structured learning materials, or you need a marketplace-first option with scope for branded delivery.",
  "rows": [
    [
      "Platform model",
      "Creator and coach platform for courses, community and coaching offerings.",
      "Education marketplace with optional own-brand channel on Business."
    ],
    [
      "Content formats",
      "Courses, workshops, coaching and community are promoted in its product overview.",
      "Online mock tests and test series, courses, PDFs and study notes, bundles and paid live classes."
    ],
    [
      "Tools",
      "Official plans describe community, messaging, analytics and other creator tools, with plan differences.",
      "Bulk question upload, AI question generation, and sales and student analytics; plan-specific AI allowances."
    ],
    [
      "Pricing structure",
      "Published Basic plan has zero fixed fee and a commission; paid tiers and separate branding setup are also listed.",
      "Free has no yearly subscription fee with a marketplace fee; Starter and Business are paid annual plans."
    ],
    [
      "Brand delivery",
      "Custom-domain branding and app options are advertised; check setup and plan conditions.",
      "Business includes branded website and mobile app, with a separate branded-channel fee."
    ]
  ],
  "questions": [
    [
      "Is TagMango also available without a fixed fee?",
      "Its public pricing lists a Basic plan with zero fixed fee and a commission. Testkart also has a Free plan with a marketplace fee, so compare the transaction costs, supported content, limits and your intended sales channels rather than assuming either is cost-free."
    ],
    [
      "Is Testkart suitable for teachers who create exam study material?",
      "Yes. Testkart has dedicated product types for mock tests, test series, online courses, notes and bundles. Teachers can list approved resources in the marketplace."
    ]
  ],
  "sources": [
    [
      "TagMango — platform and product overview",
      "https://tagmango.com/"
    ],
    [
      "TagMango — published pricing and setup options",
      "https://new.tagmango.com/pricing"
    ]
  ]
};

export default function ComparisonPage() { return <TeacherComparisonPage config={config} />; }