import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Megaphone,
  PieChart,
  Receipt,
  CreditCard,
  Wallet,
  Landmark,
  ArrowDownToLine,
  GraduationCap,
  Users,
  MessageSquare,
  Inbox,
  UserX,
  LifeBuoy,
  ClipboardCheck,
  Library,
  MonitorPlay,
  FileText,
  ListChecks,
  Radio,
  Package,
  Newspaper,
  MessageCircle,
  Briefcase,
  Layout,
  Mail,
  FileCode2,
  Settings,
  Sparkles,
  Activity,
  Gift,
  BookOpen,
  BookA,
  Building2,
  CalendarDays,
  BellRing,
  Video,
  Webcam,
  Presentation,
  Ticket,
  CalendarRange,
  CalendarClock,
  Coins,
  Flag,
  History,
  Search,
  Globe,
} from "lucide-react";
import { ANY_ADMIN, EXTRA_PAGE_RULES, hasAdminModule, type AdminModule } from "./adminPermissions";
import { ARTICLE_LIST_HREFS } from "./adminContentSurfaces";
import type { AttentionCounts } from "../endpoints/admin/dashboard/overview_GET.schema";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** The admin needs any one of these modules (helpers/adminPermissions) to see and open the page. */
  modules: AdminModule[];
  /** Every admin sees and opens the page; `modules` then only marks who gets its platform-wide parts. */
  everyAdmin?: boolean;
  /** Attention counters that show as a pending badge next to the item. */
  countKeys?: (keyof AttentionCounts)[];
  /** Extra words the command palette should match on. */
  keywords?: string;
};

export type AdminNavGroup = {
  key: string;
  label: string;
  items: AdminNavItem[];
};

/** The modules an admin holds; null while signed out or loading. */
export type AdminPermissionList = readonly string[] | null;

const groups: AdminNavGroup[] = [
  {
    key: "overview",
    label: "Overview",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true, modules: ["dashboard"], keywords: "home overview" },
      { href: "/admin/search-insights", label: "Search insights", icon: Search, end: true, modules: ["dashboard"], keywords: "student search demand keywords exams topics" },
    ],
  },
  {
    key: "sales",
    label: "Sales",
    items: [
      {
        href: "/admin/sales",
        label: "Sales pipeline",
        icon: Megaphone,
        modules: ["sales"],
        countKeys: ["demoRequestsNew", "followupsOverdue"],
        keywords: "leads demo requests follow-ups crm",
      },
      {
        href: "/admin/masterclasses",
        label: "Masterclasses",
        icon: Video,
        modules: ["masterclasses"],
        keywords: "webinar events registrations reminders training teachers",
      },
    ],
  },
  {
    key: "marketing",
    label: "Marketing",
    items: [
      {
        href: "/admin/spin-win",
        label: "Campaigns",
        icon: Ticket,
        modules: ["spin_win"],
        keywords: "festival spin & win wheel lucky dwarf game rewards coupons promo codes grand prize",
      },
      {
        href: "/admin/tcoins",
        label: "Tcoins",
        icon: Coins,
        modules: ["tcoins"],
        keywords: "coins cashback wallet rewards spend limit",
      },
      {
        href: "/admin/autopilot",
        label: "Revenue autopilot",
        icon: Activity,
        modules: ["autopilot"],
        keywords: "funnel abandoned cart failed payment recovery attribution holdout revenue",
      },
    ],
  },
  {
    key: "finance",
    label: "Finance",
    items: [
      { href: "/admin/finance", label: "Finance overview", icon: PieChart, end: true, modules: ["finance"], keywords: "revenue fees payouts" },
      { href: "/admin/finance/invoices", label: "Commission invoices", icon: Receipt, modules: ["finance"], keywords: "GST platform fees tax invoices teacher" },
      { href: "/admin/affiliates", label: "Affiliate program", icon: Gift, modules: ["finance"], keywords: "educational referrals commissions rewards" },
      { href: "/admin/transactions", label: "Transactions", icon: Receipt, end: true, modules: ["transactions"], countKeys: ["staleOrders"], keywords: "orders payments payu cashfree invoices reconciliation refunds disputes" },
      { href: "/admin/transactions/payu-settlements", label: "PayU settlements", icon: Wallet, modules: ["payu_settlements"], keywords: "UTR settlement PayU fees GST refunds adjustments" },
      { href: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard, modules: ["subscriptions"], countKeys: ["subscriptionsExpiring7d"], keywords: "plans trials mandates" },
      { href: "/admin/teachers/earnings", label: "Teacher earnings", icon: Wallet, modules: ["teacher_earnings"], keywords: "wallet balance" },
      { href: "/admin/teachers/withdrawals", label: "Withdrawal requests", icon: ArrowDownToLine, modules: ["teacher_withdrawals"], countKeys: ["teacherWithdrawals"], keywords: "payout teacher" },
      { href: "/admin/teachers/bank-details", label: "Bank details", icon: Landmark, modules: ["teacher_bank_details"], countKeys: ["teacherBankPending"], keywords: "verify kyc pan teacher" },
      { href: "/admin/students/withdrawals", label: "Student withdrawals", icon: ArrowDownToLine, modules: ["student_withdrawals"], countKeys: ["studentWithdrawals"], keywords: "payout prize" },
      { href: "/admin/students/bank-details", label: "Student bank details", icon: Landmark, modules: ["student_bank_details"], countKeys: ["studentBankPending"], keywords: "verify kyc pan" },
    ],
  },
  {
    key: "users",
    label: "Users",
    items: [
      { href: "/admin/teachers", label: "Teachers", icon: GraduationCap, modules: ["teachers"], keywords: "impersonate verify" },
      { href: "/admin/students", label: "Students", icon: Users, modules: ["students"], keywords: "learners" },
      {
        href: "/admin/organizations",
        label: "Organizations",
        icon: Building2,
        modules: ["organizations"],
        keywords: "organisations institutes coaching schools colleges universities",
      },
      { href: "/admin/teachers/inquiries", label: "Teacher inquiries", icon: MessageSquare, modules: ["teacher_inquiries"], countKeys: ["inquiriesPending"], keywords: "institute leads" },
      { href: "/admin/teachers/live-teaching", label: "Live teaching", icon: Video, modules: ["live_teaching"], countKeys: ["liveTeachingPending"], keywords: "1:1 mentorship tutors group classes approve application intro video" },
      { href: "/admin/contact-submissions", label: "Contact submissions", icon: Inbox, modules: ["contact_submissions"], countKeys: ["contactNew"], keywords: "messages contact form" },
      { href: "/admin/store-submissions", label: "Website submissions", icon: Globe, modules: ["transactions"], keywords: "teachapp store forms events registrations contact messages device ip source" },
      { href: "/admin/deleted-accounts", label: "Deleted accounts", icon: UserX, modules: ["deleted_accounts"] },
      { href: "/admin/support?status=open", label: "Support inbox", icon: LifeBuoy, modules: ["support"], countKeys: ["supportUnread"], keywords: "tickets threads help" },
    ],
  },
  {
    key: "content",
    label: "Catalogue",
    items: [
      { href: "/admin/catalogue", label: "Catalogue dashboard", icon: LayoutDashboard, modules: ["catalogue"], keywords: "catalogue overview coverage publishing gaps tests courses notes" },
      { href: "/admin/exam-spotlights", label: "Exam spotlights", icon: Sparkles, modules: ["catalogue"], keywords: "homepage featured exams trending products schedule" },
      { href: "/admin/content-reviews", label: "Content reviews", icon: ClipboardCheck, modules: ["content_reviews"], countKeys: ["reviewsPending"], keywords: "approve moderation" },
      { href: "/admin/content-reviews/bonus-claims", label: "Bonus claims", icon: Gift, modules: ["bonus_programs"], keywords: "campaign teacher creator exam bonus credit payout" },
      { href: "/admin/content-reviews/exam-bonus", label: "Exam Bonus", icon: Newspaper, modules: ["bonus_programs"], keywords: "campaign teacher exam news slots bonus" },
      { href: "/admin/courses", label: "Courses", icon: MonitorPlay, modules: ["courses"] },
      { href: "/admin/notes", label: "Study notes", icon: FileText, modules: ["notes"], keywords: "digital products pdf" },
      { href: "/admin/test-series", label: "Test series", icon: ListChecks, modules: ["test_series"], keywords: "mock tests" },
      { href: "/admin/live-tests", label: "Live tests", icon: Radio, modules: ["live_tests"], countKeys: ["prizesUndistributed"], keywords: "competitions prizes" },
      { href: "/admin/bundles", label: "Bundles", icon: Package, modules: ["bundles"] },
      {
        href: "/admin/price-history",
        label: "Price history",
        icon: History,
        modules: ["courses", "notes", "test_series", "live_tests", "bundles", "live_courses"],
        keywords: "price change audit log teacher pricing increase decrease free paid discount",
      },
      {
        href: "/admin/live-lessons",
        label: "1:1 live classes",
        icon: Webcam,
        modules: ["live_lessons"],
        keywords: "1:1 live lessons video classroom booking mentorship session trial package teacher learner no-show reports",
      },
      {
        href: "/admin/live-courses",
        label: "Live courses",
        icon: Presentation,
        modules: ["live_courses"],
        keywords: "live batch multi-week group classes timetable enrolments refunds cashfree attendance",
      },
    ],
  },
  {
    key: "knowledge",
    label: "Content",
    items: [
      { href: "/admin/content", label: "Content dashboard", icon: LayoutDashboard, end: true, modules: ["content"], keywords: "site content seo blog guides pages editorial metadata" },
      { href: "/admin/exam-content", label: "Exam content", icon: Library, modules: ["exam_content"], keywords: "exams subjects categories" },
      { href: ARTICLE_LIST_HREFS.blog, label: "Blog posts", icon: Newspaper, modules: ["blog"], keywords: "articles seo categories" },
      { href: ARTICLE_LIST_HREFS.knowledge_base, label: "Help pages", icon: BookOpen, modules: ["blog"], keywords: "knowledge base guides articles support help centre categories" },
      { href: "/admin/blog/comments", label: "Comments", icon: MessageCircle, modules: ["blog_comments"], countKeys: ["blogCommentsPending"], keywords: "moderate blog" },
      {
        href: "/admin/current-affairs",
        label: "Current Affairs",
        icon: CalendarDays,
        modules: ["current_affairs"],
        keywords: "daily digest editorial analysis weekly monthly quiz gk upsc",
      },
      {
        href: "/admin/news",
        label: "News",
        icon: BellRing,
        modules: ["exam_news"],
        keywords: "exam news results admit card answer key syllabus cut-off date change notification",
      },
      {
        href: "/admin/govt-exams-calendar",
        label: "Exam Calendar",
        icon: CalendarRange,
        modules: ["govt_exams_calendar"],
        keywords: "government govt sarkari exam dates calendar upsc ssc ibps rrb state open applications last date deadlines",
      },
      {
        href: "/admin/glossary",
        label: "Glossary",
        icon: BookA,
        modules: ["glossary"],
        keywords: "terms definitions dictionary seo slug related terms",
      },
      {
        href: "/admin/content-reports",
        label: "Content reports",
        icon: Flag,
        modules: ["content_reports"],
        countKeys: ["contentReportsNew"],
        keywords: "report an issue mistake error correction typo broken link outdated feedback",
      },
    ],
  },
  {
    key: "site",
    label: "Site",
    items: [
      { href: "/admin/careers", label: "Careers", icon: Briefcase, modules: ["careers"], keywords: "jobs applications" },
      { href: "/admin/press", label: "Press", icon: Newspaper, modules: ["news"], keywords: "press coverage media mentions news events" },
      { href: "/admin/static-pages", label: "Static pages", icon: Layout, modules: ["static_pages"], keywords: "terms privacy about" },
      { href: "/admin/email-templates", label: "Email templates", icon: Mail, modules: ["email_templates"], keywords: "resend notifications" },
      { href: "/admin/api-docs", label: "API docs", icon: FileCode2, modules: ["api_docs"], keywords: "endpoints reference" },
      {
        href: "/admin/settings",
        label: "Settings",
        icon: Settings,
        modules: ["settings", "admins"],
        everyAdmin: true,
        keywords: "admins roles access permissions ai provider scripts connected ai apps claude chatgpt disconnect",
      },
    ],
  },
  {
    key: "ai",
    label: "AI",
    items: [
      { href: "/admin/ai-questions", label: "AI questions", icon: Sparkles, modules: ["ai_questions"], keywords: "generated review export" },
      { href: "/admin/ai-usage", label: "AI usage", icon: Activity, modules: ["ai_usage"], countKeys: ["aiFailed7d"], keywords: "logs failures teachers" },
    ],
  },
];

const isAllowed = (item: AdminNavItem, permissions: AdminPermissionList): boolean =>
  (item.everyAdmin === true && permissions !== null) || hasAdminModule(permissions, item.modules);

const visibleGroups = (permissions: AdminPermissionList): AdminNavGroup[] =>
  groups
    .map((group) => ({ ...group, items: group.items.filter((item) => isAllowed(item, permissions)) }))
    .filter((group) => group.items.length > 0);

const countFor = (item: AdminNavItem, attention: AttentionCounts | undefined): number => {
  if (!attention || !item.countKeys) return 0;
  return item.countKeys.reduce((sum, key) => sum + (attention[key] ?? 0), 0);
};

const groupCount = (group: AdminNavGroup, attention: AttentionCounts | undefined): number =>
  group.items.reduce((sum, item) => sum + countFor(item, attention), 0);

/** An item's route without the query it may link with (the Support inbox opens on ?status=open). */
const pathOf = (href: string): string => href.split("?")[0];

/** Whether a location's query carries every param an item's href links with, to tell apart items that share a path. */
const queryMatches = (href: string, search: string): boolean => {
  const wanted = [...new URLSearchParams(href.split("?")[1] ?? "")];
  const actual = new URLSearchParams(search);
  return wanted.length > 0 && wanted.every(([key, value]) => actual.get(key) === value);
};

/**
 * The most specific item for a path, so /admin/teachers/earnings picks Teacher earnings, not Teachers.
 * Items on the same path are told apart by the query in `search`; the first one wins when none match.
 */
const findByPath = (pathname: string, search = ""): AdminNavItem | undefined => {
  const path = pathOf(pathname);
  let match: AdminNavItem | undefined;
  for (const group of groups) {
    for (const item of group.items) {
      const itemPath = pathOf(item.href);
      const hit = item.end ? path === itemPath : path === itemPath || path.startsWith(`${itemPath}/`);
      if (!hit) continue;
      const longer = !match || itemPath.length > pathOf(match.href).length;
      const better =
        !!match &&
        itemPath.length === pathOf(match.href).length &&
        queryMatches(item.href, search) &&
        !queryMatches(match.href, search);
      if (longer || better) match = item;
    }
  }
  return match;
};

/** Which pages an admin can open, given a path that may carry a query string. */
const canOpen = (href: string, permissions: AdminPermissionList): boolean => {
  const item = findByPath(href);
  if (item) return isAllowed(item, permissions);
  const path = href.split("?")[0];
  const extra = Object.keys(EXTRA_PAGE_RULES).find((p) => path === p || path.startsWith(`${p}/`));
  if (!extra) return true;
  const rule = EXTRA_PAGE_RULES[extra];
  return rule === ANY_ADMIN || hasAdminModule(permissions, rule);
};

/**
 * Where to send an admin who opens a page they cannot use: their first sidebar page that a module
 * unlocks, else their profile.
 */
const homeHref = (permissions: AdminPermissionList): string =>
  visibleGroups(permissions)
    .flatMap((group) => group.items)
    .find((item) => hasAdminModule(permissions, item.modules))?.href ?? "/admin/profile";

export const adminNavigation = { groups, visibleGroups, isAllowed, countFor, groupCount, findByPath, canOpen, homeHref };
