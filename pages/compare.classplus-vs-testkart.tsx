import React from "react";
import { TeacherComparisonPage, type ComparisonConfig } from "../components/TeacherComparisonPage";

const config: ComparisonConfig = {
  "competitor": "Classplus",
  "slug": "classplus",
  "title": "Classplus vs Testkart: Pricing, Features & Alternatives",
  "description": "Compare Classplus and Testkart for coaching institutes, online courses and mock tests. Explore Testkart's Free, Starter and Business plans and branded app.",
  "heroLead": "Looking for a Classplus alternative? If you teach competitive exams or run a coaching institute, Testkart gives you two ways to sell: list your educational products on a marketplace, or build your own branded website and app with Business.",
  "decision": "Choose a platform for the way you teach",
  "intro": "Classplus describes its platform around establishing a branded teaching business. Testkart combines an education marketplace with optional own-brand delivery. For a teacher still building a catalogue, the Free plan offers a way to publish first; for established institutes, Business adds a branded experience.",
  "competitorFit": "Consider Classplus if you prioritise an own-brand coaching app and website, online lessons and assessments, or its growth and marketing services. Its public materials also describe storage and enrolment allowances on certain packages.",
  "testkartFit": "Consider Testkart if exam-focused content is central to your business, you want students to discover your approved products on a marketplace, and you want an upgrade path to your own branded academy.",
  "rows": [
    [
      "Platform model",
      "Branded teaching app and website with education business tools.",
      "Education marketplace on all three plans; branded website and mobile app on Business."
    ],
    [
      "Teaching and assessments",
      "Online tests, recorded courses and live classes are listed.",
      "Mock tests, test series, courses, notes, PDFs and bundles; paid live classes on all plans."
    ],
    [
      "Content and storage",
      "The published annual package lists unlimited storage and recorded courses; confirm package conditions.",
      "25 GB, 100 GB or 300 GB storage by plan; Free has a publishing cap, paid plans have unlimited product publishing."
    ],
    [
      "Pricing structure",
      "Official pages advertise annual packages and a separate monthly promotional offer. Confirm the applicable quote and fees.",
      "₹0 annual subscription on Free; Starter and Business are annual paid plans, with marketplace fees."
    ],
    [
      "Brand delivery",
      "Own branded app and website are promoted; confirm what is included in your quote.",
      "Business includes a branded website and app, with separate branded-channel and marketplace rates."
    ]
  ],
  "questions": [
    [
      "Is Testkart an alternative to Classplus for coaching institutes?",
      "Yes, if you need an online education marketplace or a branded teaching website and app alongside exam preparation tools. Classplus also advertises branded teaching infrastructure and assessment tools, so compare the full workflows you need."
    ],
    [
      "Can I start with a marketplace and add a branded app later?",
      "Yes. Testkart offers a Free plan for marketplace publishing and Business for a branded website and mobile app. Check the current plan and discuss your setup before upgrading."
    ]
  ],
  "sources": [
    [
      "Classplus — product overview and annual plans",
      "https://classplusapp.com/new-web"
    ],
    [
      "Classplus — monthly offer",
      "https://monthly.classplusapp.com/"
    ],
    [
      "Classplus — teaching and assessment tools",
      "https://classplusapp.com/diy-new/"
    ]
  ]
};

export default function ComparisonPage() { return <TeacherComparisonPage config={config} />; }