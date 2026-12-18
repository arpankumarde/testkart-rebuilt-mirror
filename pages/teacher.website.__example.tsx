import { defineScreens, pending } from "@floot/examples";
import type { OutputType as Session } from "../endpoints/auth/session_GET.schema";
import type { OutputType as Blog } from "../endpoints/teacher/blog/list_GET.schema";
import type { OutputType as Info } from "../endpoints/teacher/store/info_GET.schema";
import type { OutputType as Store } from "../endpoints/teacher/store_GET.schema";
import { EMPTY_STORE_CONTACT } from "../helpers/storePages";
import { EMPTY_STORE_TRACKING } from "../helpers/storeTracking";

const session = (teacherRole: "owner" | "manager"): Session => ({
  user: {
    id: 1001,
    email: "teacher@example.com",
    displayName: "Example Academy",
    avatarUrl: null,
    role: "teacher",
    teacherRole,
    mobileNumber: "9000000000",
    mobileVerified: true,
    emailVerified: true,
    onboardingCompleted: true,
    currentOccupation: "teacher",
  },
  impersonatorAdminId: 1,
});

const live: Store = {
  eligible: true,
  suggestedName: "",
  store: { handle: "example", host: "example.teachapp.in", subdomainEnabled: true, state: "live", nextRenameAt: null },
  domain: null,
};

const info: Info = {
  storeName: "Example Academy",
  url: "https://example.teachapp.in",
  canChange: true,
  theme: "playful",
  contactSaved: false,
  contact: { ...EMPTY_STORE_CONTACT, supportEmail: "teacher@example.com" },
  tracking: EMPTY_STORE_TRACKING,
  pages: [
    { kind: "terms", title: "Terms of use", content: null, published: false, updatedAt: null },
    { kind: "privacy", title: "Privacy policy", content: null, published: false, updatedAt: null },
    { kind: "refunds", title: "Refund policy", content: null, published: false, updatedAt: null },
  ],
};

const blog: Blog = {
  site: { state: "live", url: "https://example.teachapp.in", canChange: true, eligible: true },
  posts: [],
  categories: [],
};

export default defineScreens({
  backend: {
    "auth/session_GET": session("owner"),
    "teacher/store_GET": live,
    "teacher/store/info_GET": info,
    "teacher/blog/list_GET": blog,
    "teacher/dashboard/overview_GET": pending,
    "teacher/creator-bonus/status_GET": pending,
    "teacher/live-teaching/status_GET": pending,
    "masterclasses/list_GET": pending,
  },
  screens: [
    {
      title: "Way in from the main sidebar",
      route: "/teacher/promo-codes",
      backend: { "teacher/promo-codes/list_GET": pending },
    },
    { title: "Overview", route: "/teacher/website" },
    { title: "Domain", route: "/teacher/website/domain" },
    { title: "Theme", route: "/teacher/website/theme" },
    { title: "Blog", route: "/teacher/blog" },
    { title: "Legal pages", route: "/teacher/website/pages" },
    { title: "Legal page editor", route: "/teacher/website/pages/terms" },
    { title: "Contact details", route: "/teacher/website/contact" },
    { title: "Tracking and ads", route: "/teacher/website/tracking" },
    {
      title: "Before the website is created",
      route: "/teacher/website/theme",
      backend: { "teacher/store_GET": { eligible: true, suggestedName: "example", store: null, domain: null } },
    },
    {
      title: "Plan without a website",
      route: "/teacher/website/domain",
      backend: { "teacher/store_GET": { eligible: false, suggestedName: "example", store: null, domain: null } },
    },
    { title: "Team manager", route: "/teacher/website", backend: { "auth/session_GET": session("manager") } },
  ],
});
