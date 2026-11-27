import { R2_PUBLIC_URL } from "./_publicConfigs";

/**
 * Content for the /app landing page.
 *
 * The app is Android-only: testkart-app's app.config has an empty `ios` block
 * and its ForceUpdate screen only links to Play, so the page shows no App
 * Store badge. APP_STORE_NAME is the listing's own title on Google Play
 * (checked 2026-11-17: free, with in-app purchases, category Education).
 */
export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.testkart.mocktest.courses.studynotes";

export const PLAY_BADGE_IMAGE =
  "https://cdn.testkart.in/platform/app/google-playstore.png";

export const APP_STORE_NAME = "Testkart: Student App";

/**
 * The app's Play Store screenshots, served straight from the R2 bucket at
 * platform/app/screenN.png on the public CDN host. Each is 1080 x 2160 (9:18),
 * the same ratio as AppPhoneMockup's screen, so each is shown whole.
 */
export interface AppScreen {
  src: string;
  alt: string;
  width: number;
  height: number;
}

const screen = (n: number, alt: string): AppScreen => ({
  src: `https://${R2_PUBLIC_URL}/platform/app/screen${n}.png`,
  alt,
  width: 1080,
  height: 2160,
});

const SCREENS = {
  screen1: screen(1, "Testkart app home screen with a search bar for mock tests, courses and study notes"),
  screen2: screen(2, "Mock test listing in the Testkart app showing questions, duration, rating and price"),
  screen3: screen(3, "UGC NET recorded course page in the Testkart app with level, educator and price"),
  screen4: screen(4, "RRB Group D mock test in progress in the Testkart app with a timer and question palette"),
  screen5: screen(5, "Student library in the Testkart app with test series progress and purchased study notes"),
  screen6: screen(6, "Live competition leaderboard in the Testkart app ranking students by score and time"),
};

export const HERO_SCREENS = {
  front: SCREENS.screen1,
  back: SCREENS.screen2,
};

export const ALL_SCREENS: AppScreen[] = Object.values(SCREENS);

export type ArtTone = "peach" | "lavender" | "mint" | "butter" | "powder";

export interface AppFeature {
  id: string;
  label: string;
  title: string;
  description: string;
  note: string;
  href: string;
  cta: string;
  screen: AppScreen;
  tone: ArtTone;
  shape: number;
}

/**
 * Only features the shipped app has. Current affairs is web-only today (no
 * route for it in testkart-app/src/app), so it is left out until the app
 * carries it.
 */
export const APP_FEATURES: AppFeature[] = [
  {
    id: "courses",
    label: "learn",
    title: "Courses from Expert Educators",
    description:
      "Learn from recorded online courses built by teachers who prepare students for competitive exams. Every course shows its level, educator, lessons and price before you enrol, so you know exactly what you are getting.",
    note: "See the level and price before you enrol.",
    href: "/course",
    cta: "Browse online courses",
    screen: SCREENS.screen3,
    tone: "lavender",
    shape: 1,
  },
  {
    id: "mock-tests",
    label: "practise",
    title: "Mock Tests & Previous-Year Questions",
    description:
      "Practise with full-length mock tests, test series and previous-year questions in a real exam interface, with a running timer, a question palette and subject-wise sections. Each test series lists its questions, time limit and reviews up front.",
    note: "Questions, time limit and reviews, all up front.",
    href: "/mock-test",
    cta: "Explore mock tests",
    screen: SCREENS.screen4,
    tone: "mint",
    shape: 2,
  },
  {
    id: "study-notes",
    label: "revise",
    title: "Study Notes & PDFs",
    description:
      "Read study notes, PDFs and eBooks written by experienced teachers, right inside the app. Everything you buy stays in your library next to your test series progress, ready for quick revision.",
    note: "Free notes sit right next to the paid ones.",
    href: "/study-notes",
    cta: "Find study notes",
    screen: SCREENS.screen5,
    tone: "butter",
    shape: 3,
  },
  {
    id: "live-competitions",
    label: "compete",
    title: "Live Competitions & Learning Challenges",
    description:
      "Join live tests scheduled by educators, attempt them alongside other students and see where you stand on the leaderboard. Some competitions are free to enter, and some offer prizes for the top ranks.",
    note: "Your rank, score and time on one leaderboard.",
    href: "/live-test",
    cta: "See live competitions",
    screen: SCREENS.screen6,
    tone: "peach",
    shape: 4,
  },
];

export interface AppStep {
  title: string;
  text: string;
  tone: ArtTone;
}

export const APP_STEPS: AppStep[] = [
  {
    title: "Download the App",
    text: "Get Testkart free from Google Play, then create a student account or sign in with the one you use on testkart.in.",
    tone: "peach",
  },
  {
    title: "Explore Learning Resources",
    text: "Search for your exam to discover mock tests, expert-led courses and study notes made for it.",
    tone: "mint",
  },
  {
    title: "Start Preparing",
    text: "Practise with timed tests, learn lesson by lesson and join live competitions to see how you rank.",
    tone: "lavender",
  },
];

/**
 * Visible FAQ copy, also emitted as FAQPage structured data, so the two never
 * drift. `link.text` must appear verbatim in `answer`; it is rendered as a
 * link in place. Facts as of 2026-11-17: 1,715 exams across 27 categories;
 * free study notes, courses and live tests exist alongside paid ones.
 */
export interface AppFaq {
  question: string;
  answer: string;
  link?: { text: string; href: string };
}

export const APP_FAQS: AppFaq[] = [
  {
    question: "What is the Testkart app?",
    answer:
      "Testkart: Student App is the official Android app of Testkart, an online marketplace where educators publish mock tests, courses and study notes for competitive exams. The app brings all of it to your phone, along with live competitions and a library of everything you have bought.",
  },
  {
    question: "Is it free to download?",
    answer:
      "Yes. The app is free to download from Google Play. Some study notes, courses and live competitions are free, while paid test series, courses and notes show their price before you buy.",
  },
  {
    question: "Is it available on iPhone?",
    answer:
      "Not yet. The app is available for Android phones only. On an iPhone or iPad you can use the full Testkart website in your browser with the same account.",
  },
  {
    question: "Which exams can I prepare for?",
    answer:
      "Testkart lists over 1,700 exams across SSC, banking, railway, teaching, defence, state government recruitment, engineering, medical and more. Mock tests, courses and notes are created by educators, so what is available differs from exam to exam. Browse the full list on the Exams page.",
    link: { text: "Exams page", href: "/exams" },
  },
  {
    question: "How do live competitions work?",
    answer:
      "A live competition is a test an educator schedules for a fixed date and time. You enrol in advance, free or paid depending on the test, attempt it while it is live and then see your score and rank on the leaderboard. When a competition offers prizes, the prize for each top rank is shown on its page before you enrol.",
  },
  {
    question: "How do I contact support?",
    answer:
      "Email hello@testkart.in, call +91 96545 48384, or send us a message from the Contact page.",
    link: { text: "Contact page", href: "/contact" },
  },
];
