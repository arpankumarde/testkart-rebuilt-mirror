import React from "react";
import { TeacherComparisonPage, type ComparisonConfig } from "../components/TeacherComparisonPage";

const config: ComparisonConfig = {
  "competitor": "Learnyst",
  "slug": "learnyst",
  "title": "Learnyst vs Testkart: Pricing, Mock Tests & Features",
  "description": "Compare Learnyst and Testkart for online courses, mock tests, content protection and branded education. Review Testkart's teacher plans and marketplace fees.",
  "heroLead": "Comparing Learnyst and Testkart for your exam preparation business? Explore Testkart’s mock test tools, question generation, study notes and teacher marketplace. Start with a Free plan or choose Business for your branded website, app and video DRM.",
  "decision": "Choose between different education delivery and fee models",
  "intro": "Both platforms address education businesses. Learnyst publishes offerings for courses, assessments and protected content, including plans listed without revenue share. Testkart offers a marketplace publishing model with three annual plan options, plus its Business plan for branded selling.",
  "competitorFit": "Consider Learnyst if protected course hosting, assessment tools, marketing and a subscription plan with no revenue share are important to your requirements. Its plan levels offer different features and terms.",
  "testkartFit": "Consider Testkart if you want to publish educational products into an existing exam marketplace, start without an annual subscription, or expand into branded selling when your catalogue grows.",
  "rows": [
    [
      "Platform model",
      "Online learning platform for courses, assessments and branded learning.",
      "Teacher marketplace plus branded website and app on Business."
    ],
    [
      "Courses and mock tests",
      "Official pricing lists courses, live classes, mock tests and test series in its offerings.",
      "Courses, exam-focused test series, study notes, PDFs and bundles; bulk question upload and AI question generation."
    ],
    [
      "Video protection",
      "DRM protection is listed in its published offerings; confirm the exact plan.",
      "Video DRM on Business; separate storage allowance for each Testkart plan."
    ],
    [
      "Pricing structure",
      "Official pricing lists revenue-share plans and other plans with 0% revenue share; fixed charges and other terms vary.",
      "Free has no annual subscription fee with a marketplace fee. Two paid annual tiers reduce marketplace rates; Business has a branded rate."
    ],
    [
      "Branded delivery",
      "Custom domains and apps are listed, with plan and app deployment conditions.",
      "Business plan includes branded website and app; deployment requirements apply."
    ]
  ],
  "questions": [
    [
      "Do both Learnyst and Testkart offer mock tests?",
      "Yes. Learnyst lists mock tests and test series in its public plans. Testkart also offers exam practice tools and a marketplace where approved educational products can be listed. Check the assessment features that matter most for your exams."
    ],
    [
      "Does Testkart offer video DRM protection?",
      "Video DRM is included in Testkart's Business plan. Never assume any content protection eliminates all copying, and review your requirements with the team."
    ]
  ],
  "sources": [
    [
      "Learnyst — pricing and feature comparison",
      "https://www.learnyst.com/pricing"
    ],
    [
      "Learnyst — courses, test series and protection",
      "https://www.learnyst.com/leap-pricing"
    ]
  ]
};

export default function ComparisonPage() { return <TeacherComparisonPage config={config} />; }