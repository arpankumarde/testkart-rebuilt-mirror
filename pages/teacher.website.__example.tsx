import { defineScreens, pending } from "@floot/examples";
import type { OutputType as Session } from "../endpoints/auth/session_GET.schema";
import type { OutputType as Blog } from "../endpoints/teacher/blog/list_GET.schema";
import type { OutputType as Post } from "../endpoints/teacher/blog/post_GET.schema";
import type { OutputType as Appearance } from "../endpoints/teacher/store/appearance_GET.schema";
import type { OutputType as Info } from "../endpoints/teacher/store/info_GET.schema";
import type { OutputType as Store } from "../endpoints/teacher/store_GET.schema";
import { EMPTY_STORE_CONTACT } from "../helpers/storePages";
import { allPostTypes } from "../helpers/storePosts";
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
  categories: [],
  ownTypes: [{ slug: "success-stories", name: "Success stories", label: "Success stories" }],
  posts: [
    {
      id: 1,
      title: "How to prepare for SSC CGL in 90 days",
      slug: "ssc-cgl-90-days",
      type: "blog",
      published: true,
      publishedAt: new Date("2026-12-12T06:00:00Z"),
      publishAt: null,
      updatedAt: new Date("2026-12-12T06:00:00Z"),
      coverUrl: null,
      coverAlt: "",
      tags: ["SSC CGL"],
      summary: "A week by week plan that covers every section, with time left for revision.",
    },
    {
      id: 2,
      title: "RRB NTPC application dates announced",
      slug: "rrb-ntpc-dates",
      type: "exam-notifications",
      published: false,
      publishedAt: null,
      publishAt: new Date("2027-01-05T04:30:00Z"),
      updatedAt: new Date("2026-12-20T06:00:00Z"),
      coverUrl: null,
      coverAlt: "",
      tags: [],
      summary: "When the form opens, the last date, and the fee.",
    },
    {
      id: 3,
      title: "From night shifts to a bank PO",
      slug: "night-shifts-to-bank-po",
      type: "success-stories",
      published: false,
      publishedAt: null,
      publishAt: null,
      updatedAt: new Date("2026-12-18T06:00:00Z"),
      coverUrl: null,
      coverAlt: "",
      tags: [],
      summary: "",
    },
  ],
};

const post: Post = {
  site: blog.site,
  post: {
    ...blog.posts[0],
    excerpt: "A week by week plan that covers every section.",
    content: "<h2>Weeks 1 to 4</h2><p>Start with the syllabus and one paper a week.</p>",
    coverKey: null,
    seoTitle: "",
    seoDescription: "",
  },
};

const appearance: Appearance = {
  postLayout: "list",
  nav: null,
  footer: null,
  contents: {
    sections: {
      courses: true,
      "test-series": true,
      "live-tests": false,
      "study-notes": false,
      bundles: false,
      "live-courses": false,
      "one-on-one": false,
      free: true,
      events: false,
    },
    types: allPostTypes(
      blog.ownTypes,
      blog.posts.map((one) => one.type)
    ).map((type) => ({ ...type, hasPosts: type.slug === "blog" })),
    pages: [{ kind: "terms", title: "Terms of use", href: "/legal/terms" }],
  },
};

export default defineScreens({
  backend: {
    "auth/session_GET": session("owner"),
    "teacher/store_GET": live,
    "teacher/store/info_GET": info,
    "teacher/blog/list_GET": blog,
    "teacher/blog/post_GET": post,
    "teacher/store/appearance_GET": appearance,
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
    { title: "Header and navigation", route: "/teacher/website/navigation" },
    { title: "Footer", route: "/teacher/website/footer" },
    { title: "Posts", route: "/teacher/website/posts" },
    { title: "Post layout", route: "/teacher/website/posts/layout" },
    { title: "New post", route: "/teacher/website/posts/new" },
    { title: "First blog", route: "/teacher/website/posts/new?type=blog", backend: { "teacher/blog/list_GET": { ...blog, posts: [], ownTypes: [] } } },
    { title: "No posts, own types", route: "/teacher/website/posts", backend: { "teacher/blog/list_GET": { ...blog, posts: [] } } },
    { title: "New post editor", route: "/teacher/website/posts/new?type=success-stories" },
    { title: "Edit post", route: "/teacher/website/posts/1" },
    { title: "No posts", route: "/teacher/website/posts", backend: { "teacher/blog/list_GET": { ...blog, posts: [], ownTypes: [] } } },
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
