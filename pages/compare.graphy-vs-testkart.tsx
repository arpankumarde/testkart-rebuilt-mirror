import React from "react";
import { TeacherComparisonPage, type ComparisonConfig } from "../components/TeacherComparisonPage";

const config: ComparisonConfig = {
  "competitor": "Graphy",
  "slug": "graphy",
  "title": "Graphy vs Testkart: Pricing, Features & Alternatives",
  "description": "Compare Graphy and Testkart for selling courses, digital learning resources and mock tests. Explore Testkart's marketplace and teacher pricing plans.",
  "heroLead": "Looking for a Graphy alternative as an educator? Sell structured exam courses, test series, study notes and bundles from one Testkart catalogue. Start with the Free marketplace plan, then add your own branded website and app as you grow.",
  "decision": "Course business or exam-first education catalogue?",
  "intro": "Graphy offers tools for a broad range of digital creators, including course products, packages, webinars and memberships. Testkart is designed around educational content and exam practice, with a marketplace for approved teacher products and a Business option for branded delivery.",
  "competitorFit": "Consider Graphy if membership offerings, creator-focused website building and marketing features are a major part of your business. Its published materials also describe sales analytics, digital products and course packages.",
  "testkartFit": "Consider Testkart if your catalogue combines exam-specific test series, structured courses, PDF study material and bundles, and you want marketplace discovery plus the option of a branded learning store.",
  "rows": [
    [
      "Platform model",
      "Creator platform with website building and tools to sell learning and digital products.",
      "Education marketplace for published teacher products, with own-brand delivery on Business."
    ],
    [
      "Content types",
      "Courses, course packages, digital products, webinars and memberships are documented.",
      "Mock tests and test series, online courses, study notes, PDFs and bundles; paid live classes."
    ],
    [
      "Creator workflows",
      "Memberships, coupon tools, sales tracking and marketing capabilities are described.",
      "AI question generation, bulk question uploads, sales and learner analytics; promo codes on Starter and Business."
    ],
    [
      "Pricing structure",
      "Public pricing displays annual-billed subscription plans with per-sale charges. Confirm current India-specific terms.",
      "Free has no annual subscription fee; Starter and Business are yearly plans with channel-specific fees."
    ],
    [
      "Brand delivery",
      "Website builder and custom domains are advertised; published pricing identifies an iOS app add-on.",
      "Business includes branded website and mobile app; confirm branding and launch requirements with Testkart."
    ]
  ],
  "questions": [
    [
      "Is Testkart a Graphy alternative for selling courses?",
      "Yes. Teachers can offer structured video courses alongside test series, notes and bundles. Graphy also supports creator products and memberships, so the better fit depends on whether those memberships or exam-preparation workflows are central to your offering."
    ],
    [
      "Can I sell PDFs and mock tests alongside my online course?",
      "Yes. On Testkart, teachers can publish study notes and PDFs, test series and courses under one profile, and combine suitable products into bundles. Publication is subject to review and plan limits."
    ]
  ],
  "sources": [
    [
      "Graphy — published pricing and plan features",
      "https://graphy.com/us/pricing/"
    ],
    [
      "Graphy India — products and packages",
      "https://help.graphy.com/support/solutions/articles/1060000132259-products"
    ],
    [
      "Graphy India — memberships",
      "https://help.graphy.com/support/solutions/articles/1060000132265-membership"
    ]
  ]
};

export default function ComparisonPage() { return <TeacherComparisonPage config={config} />; }