/**
 * Bridges MCP tool calls onto the existing admin endpoints.
 *
 * Floot forbids an endpoint from fetching another endpoint, so rather than issuing HTTP requests
 * this imports each admin endpoint's `handle` and invokes it with a synthetic Request. That reuses
 * every endpoint's own auth, validation and business logic instead of reimplementing it here.
 *
 * The synthetic Request carries a freshly minted, short-lived admin session cookie. The admin is
 * loaded from the database on every call, so a deactivated account stops working immediately
 * rather than when a stored token happens to expire.
 *
 * Each endpoint's session check also enforces the admin's module permissions
 * (helpers/adminPermissions), so the connector reaches exactly what the admin panel lets that
 * admin open. The checks here only fail earlier with a clearer message.
 */

import { AdminProfile } from "./AdminTypes";
import { canCallAdminApi, normalizeAdminPermissions } from "./adminPermissions";
import { db } from "./db";
import { createAdminSessionToken } from "./getAdminSession";
import { assertMcpWritable } from "./mcpPolicy";
import { extractEndpointError, unwrapEndpointPayload } from "./mcpServer";
import { SITE_ORIGIN } from "./shareLinks";

import { handle as blogPostsList } from "../endpoints/admin/blog/posts/list_GET";
import { handle as blogPostsGet } from "../endpoints/admin/blog/posts/get_GET";
import { handle as blogCategoriesList } from "../endpoints/admin/blog/categories/list_GET";
import { handle as blogCommentsList } from "../endpoints/admin/blog/comments/list_GET";
import { handle as newsList } from "../endpoints/admin/news/list_GET";
import { handle as careersList } from "../endpoints/admin/careers/list_GET";
import { handle as careersApplications } from "../endpoints/admin/careers/applications_GET";
import { handle as contentDashboard } from "../endpoints/admin/content/dashboard_GET";
import { handle as contentReviewsList } from "../endpoints/admin/content-reviews/list_GET";
import { handle as contentPreviewDetails } from "../endpoints/admin/content-preview/details_GET";
import { handle as contentPreviewQuestions } from "../endpoints/admin/content-preview/questions_GET";
import { handle as dashboardOverview } from "../endpoints/admin/dashboard/overview_GET";
import { handle as dashboardTrends } from "../endpoints/admin/dashboard/trends_GET";
import { handle as adminStats } from "../endpoints/admin/stats_GET";
import { handle as studentsList } from "../endpoints/admin/students/list_GET";
import { handle as teachersList } from "../endpoints/admin/teachers/list_GET";
import { handle as deletedAccountsList } from "../endpoints/admin/deleted-accounts/list_GET";
import { handle as ordersList } from "../endpoints/admin/orders_GET";
import { handle as productsList } from "../endpoints/admin/products/list_GET";
import { handle as coursesList } from "../endpoints/admin/courses/list_GET";
import { handle as testsList } from "../endpoints/admin/tests/list_GET";
import { handle as liveTestsList } from "../endpoints/admin/live-tests/list_GET";
import { handle as bundlesList } from "../endpoints/admin/bundles/list_GET";
import { handle as examsList } from "../endpoints/admin/exams/list_GET";
import { handle as examCategoriesList } from "../endpoints/admin/exam-categories/list_GET";
import { handle as examContentList } from "../endpoints/admin/exam-content/list_GET";
import { handle as subscriptionsList } from "../endpoints/admin/subscriptions/list_GET";
import { handle as subscriptionTransactionsList } from "../endpoints/admin/subscription-transactions/list_GET";
import { handle as financeSummary } from "../endpoints/admin/finance/summary_GET";
import { handle as earningsList } from "../endpoints/admin/earnings/list_GET";
import { handle as withdrawalsList } from "../endpoints/admin/withdrawals/list_GET";
import { handle as studentWithdrawalsList } from "../endpoints/admin/student-withdrawals/list_GET";
import { handle as supportThreads } from "../endpoints/admin/support/threads_GET";
import { handle as contactSubmissionsList } from "../endpoints/admin/contact-submissions/list_GET";
import { handle as inquiriesList } from "../endpoints/admin/inquiries_GET";
import { handle as salesContacts } from "../endpoints/admin/sales/contacts_GET";
import { handle as salesContactDetail } from "../endpoints/admin/sales/contacts/detail_GET";
import { handle as salesTeam } from "../endpoints/admin/sales/team_GET";
import { handle as adminsList } from "../endpoints/admin/admins/list_GET";
import { handle as adminsOptions } from "../endpoints/admin/admins/options_GET";
import { handle as aiConnections } from "../endpoints/admin/ai-connections_GET";
import { handle as aiQuestionsList } from "../endpoints/admin/ai-questions/list_GET";
import { handle as aiQuestionsStats } from "../endpoints/admin/ai-questions/stats_GET";
import { handle as aiUsageByTeacher } from "../endpoints/admin/ai-usage/by-teacher_GET";
import { handle as aiUsageLogs } from "../endpoints/admin/ai-usage/logs_GET";
import { handle as aiUsageSummary } from "../endpoints/admin/ai-usage/summary_GET";
import { handle as blogProductSearch } from "../endpoints/admin/blog/product-search_GET";
import { handle as catalogueDashboard } from "../endpoints/admin/catalogue/dashboard_GET";
import { handle as customExamNamesList } from "../endpoints/admin/custom-exam-names/list_GET";
import { handle as customExamNamesDuplicates } from "../endpoints/admin/custom-exam-names/duplicates_GET";
import { handle as emailTemplatesList } from "../endpoints/admin/email-templates/list_GET";
import { handle as examDashboardList } from "../endpoints/admin/exam-dashboard/list_GET";
import { handle as examSubjectsList } from "../endpoints/admin/exam-subjects/list_GET";
import { handle as scriptsGet } from "../endpoints/admin/scripts/get_GET";
import { handle as aiProviderSetting } from "../endpoints/admin/settings/ai-provider_GET";
import { handle as subscriptionSetting } from "../endpoints/admin/settings/subscription_GET";
import { handle as staticPagesList } from "../endpoints/admin/static-pages/list_GET";
import { handle as subscriptionPlansList } from "../endpoints/admin/subscription-plans/list_GET";
import { handle as subscriptionsActiveTrials } from "../endpoints/admin/subscriptions/active-trials_GET";
import { handle as subscriptionsSearchTeachers } from "../endpoints/admin/subscriptions/search-teachers_GET";
import { handle as subscriptionsTeacherOrders } from "../endpoints/admin/subscriptions/teacher-orders_GET";
import { handle as subscriptionsTrialHistory } from "../endpoints/admin/subscriptions/trial-history_GET";
import { handle as supportThreadMessages } from "../endpoints/admin/support/thread/messages_GET";
import { handle as wellKnownList } from "../endpoints/admin/well-known/list_GET";
import { handle as examProductCounts } from "../endpoints/exam-products/counts_GET";
import { handle as currentAffairsList } from "../endpoints/admin/current-affairs/list_GET";
import { handle as currentAffairsGet } from "../endpoints/admin/current-affairs/get_GET";
import { handle as currentAffairsTags } from "../endpoints/admin/current-affairs/tags_GET";
import { handle as currentAffairsSlugCheck } from "../endpoints/admin/current-affairs/slug-check_GET";
import { handle as examNewsList } from "../endpoints/admin/exam-news/list_GET";
import { handle as examNewsGet } from "../endpoints/admin/exam-news/get_GET";
import { handle as examNewsExams } from "../endpoints/admin/exam-news/exams_GET";
import { handle as examNewsSlugCheck } from "../endpoints/admin/exam-news/slug-check_GET";
import { handle as glossaryList } from "../endpoints/admin/glossary/list_GET";
import { handle as glossaryGet } from "../endpoints/admin/glossary/get_GET";
import { handle as glossarySlugCheck } from "../endpoints/admin/glossary/slug-check_GET";
import { handle as calendarList } from "../endpoints/admin/govt-exams-calendar/list_GET";
import { handle as calendarExam } from "../endpoints/admin/govt-exams-calendar/exam_GET";
import { handle as calendarContent } from "../endpoints/admin/govt-exams-calendar/content_GET";
import { handle as calendarDraft } from "../endpoints/admin/govt-exams-calendar/draft_GET";
import { handle as calendarMeta } from "../endpoints/admin/govt-exams-calendar/meta_GET";
import { handle as calendarLog } from "../endpoints/admin/govt-exams-calendar/log_GET";
import { handle as calendarNewsPosts } from "../endpoints/admin/govt-exams-calendar/news-posts_GET";
import { handle as calendarTestkartExams } from "../endpoints/admin/govt-exams-calendar/testkart-exams_GET";
import { handle as calendarTestkartPages } from "../endpoints/admin/govt-exams-calendar/testkart-pages_GET";
import { handle as contentReportsList } from "../endpoints/admin/content-reports/list_GET";
import { handle as featuredEducatorsList } from "../endpoints/admin/exams/featured-educators/list_GET";
import { handle as examSpotlightsConfig } from "../endpoints/admin/exam-spotlights/config_GET";
import { handle as featuredListingsPicks } from "../endpoints/admin/featured-listings/picks_GET";
import { handle as bonusClaims } from "../endpoints/admin/content-reviews/bonus-claims_GET";
import { handle as examCampaigns } from "../endpoints/admin/content-reviews/exam-campaigns_GET";
import { handle as priceHistoryList } from "../endpoints/admin/price-history/list_GET";
import { handle as priceHistoryProduct } from "../endpoints/admin/price-history/product_GET";
import { handle as liveCoursesList } from "../endpoints/admin/live-courses/list_GET";
import { handle as liveCoursesGet } from "../endpoints/admin/live-courses/get_GET";
import { handle as liveCoursesClasses } from "../endpoints/admin/live-courses/classes_GET";
import { handle as liveCoursesEnrollments } from "../endpoints/admin/live-courses/enrollments_GET";
import { handle as liveLessonsBookings } from "../endpoints/admin/live-lessons/bookings_GET";
import { handle as liveLessonsCalendar } from "../endpoints/admin/live-lessons/calendar_GET";
import { handle as liveLessonsIssues } from "../endpoints/admin/live-lessons/issues_GET";
import { handle as liveLessonsSession } from "../endpoints/admin/live-lessons/session_GET";
import { handle as liveLessonsTeachers } from "../endpoints/admin/live-lessons/teachers_GET";
import { handle as masterclassesList } from "../endpoints/admin/masterclasses/list_GET";
import { handle as masterclassRegistrations } from "../endpoints/admin/masterclasses/registrations_GET";
import { handle as organizationsList } from "../endpoints/admin/organizations/list_GET";
import { handle as organizationsGet } from "../endpoints/admin/organizations/get_GET";
import { handle as teacherAccountOverview } from "../endpoints/admin/teachers/account-overview_GET";
import { handle as teacherInsights } from "../endpoints/admin/teachers/insights_GET";
import { handle as teacherPlanLimits } from "../endpoints/admin/teachers/plan-limits_GET";
import { handle as liveTeachingList } from "../endpoints/admin/teachers/live-teaching/list_GET";
import { handle as businessApplicationsList } from "../endpoints/admin/business-applications/list_GET";
import { handle as promoCodesList } from "../endpoints/admin/promo-codes/list_GET";
import { handle as subscriptionsBilling } from "../endpoints/admin/subscriptions/billing_GET";
import { handle as subscriptionsIntroOffers } from "../endpoints/admin/subscriptions/intro-offers_GET";
import { handle as subscriptionsRateOverview } from "../endpoints/admin/subscriptions/rate-overview_GET";
import { handle as financeTrends } from "../endpoints/admin/finance/trends_GET";
import { handle as affiliatesDashboard } from "../endpoints/admin/affiliates/dashboard_GET";
import { handle as searchAnalytics } from "../endpoints/admin/analytics/search_GET";
import { handle as autopilotOverview } from "../endpoints/admin/autopilot/overview_GET";
import { handle as autopilotOperations } from "../endpoints/admin/autopilot/operations_GET";
import { handle as autopilotChannelStats } from "../endpoints/admin/autopilot/channel-stats_GET";
import { handle as autopilotCopyVariants } from "../endpoints/admin/autopilot/copy-variants_GET";
import { handle as spinWinCampaigns } from "../endpoints/admin/spin-win/campaigns_GET";
import { handle as spinWinCampaign } from "../endpoints/admin/spin-win/campaign_GET";
import { handle as spinWinAnalytics } from "../endpoints/admin/spin-win/analytics_GET";
import { handle as tcoinsSetting } from "../endpoints/admin/settings/tcoins_GET";

import { handle as blogPostsUpsert } from "../endpoints/admin/blog/posts/upsert_POST";
import { handle as blogPostsDelete } from "../endpoints/admin/blog/posts/delete_POST";
import { handle as blogCategoriesUpsert } from "../endpoints/admin/blog/categories/upsert_POST";
import { handle as blogCategoriesDelete } from "../endpoints/admin/blog/categories/delete_POST";
import { handle as blogCommentsModerate } from "../endpoints/admin/blog/comments/moderate_POST";
import { handle as newsUpsert } from "../endpoints/admin/news/upsert_POST";
import { handle as newsDelete } from "../endpoints/admin/news/delete_POST";
import { handle as careersCreate } from "../endpoints/admin/careers/create_POST";
import { handle as careersUpdate } from "../endpoints/admin/careers/update_POST";
import { handle as careersDelete } from "../endpoints/admin/careers/delete_POST";
import { handle as careersDeleteApplication } from "../endpoints/admin/careers/delete-application_POST";
import { handle as examContentUpsert } from "../endpoints/admin/exam-content/upsert_POST";
import { handle as examContentPublish } from "../endpoints/admin/exam-content/publish_POST";
import { handle as examContentReadyForReview } from "../endpoints/admin/exam-content/ready-for-review_POST";
import { handle as examContentUnpublish } from "../endpoints/admin/exam-content/unpublish_POST";
import { handle as examContentDelete } from "../endpoints/admin/exam-content/delete_POST";
import { handle as contentReviewDecide } from "../endpoints/admin/content-reviews/review_POST";
import { handle as supportThreadReply } from "../endpoints/admin/support/thread/reply_POST";
import { handle as currentAffairsSave } from "../endpoints/admin/current-affairs/save_POST";
import { handle as currentAffairsStatus } from "../endpoints/admin/current-affairs/status_POST";
import { handle as currentAffairsDuplicate } from "../endpoints/admin/current-affairs/duplicate_POST";
import { handle as currentAffairsDelete } from "../endpoints/admin/current-affairs/delete_POST";
import { handle as examNewsSave } from "../endpoints/admin/exam-news/save_POST";
import { handle as examNewsStatus } from "../endpoints/admin/exam-news/status_POST";
import { handle as examNewsDelete } from "../endpoints/admin/exam-news/delete_POST";
import { handle as glossarySave } from "../endpoints/admin/glossary/save_POST";
import { handle as glossaryUnpublish } from "../endpoints/admin/glossary/unpublish_POST";
import { handle as glossaryDelete } from "../endpoints/admin/glossary/delete_POST";
import { handle as calendarExamSave } from "../endpoints/admin/govt-exams-calendar/exam-save_POST";
import { handle as calendarExamDelete } from "../endpoints/admin/govt-exams-calendar/exam-delete_POST";
import { handle as calendarExamVerify } from "../endpoints/admin/govt-exams-calendar/exam-verify_POST";
import { handle as calendarDeadlineExtend } from "../endpoints/admin/govt-exams-calendar/deadline-extend_POST";
import { handle as calendarContentSave } from "../endpoints/admin/govt-exams-calendar/content-save_POST";
import { handle as calendarLogAdd } from "../endpoints/admin/govt-exams-calendar/log-add_POST";
import { handle as calendarLogDelete } from "../endpoints/admin/govt-exams-calendar/log-delete_POST";
import { handle as calendarPublish } from "../endpoints/admin/govt-exams-calendar/publish_POST";
import { handle as customPageCreate } from "../endpoints/admin/exam-content/custom-page/create_POST";
import { handle as customPageUpdate } from "../endpoints/admin/exam-content/custom-page/update_POST";
import { handle as customPageDelete } from "../endpoints/admin/exam-content/custom-page/delete_POST";
import { handle as contentReportUpdate } from "../endpoints/admin/content-reports/update_POST";

type EndpointHandler = (request: Request) => Promise<Response>;

// The admin GET endpoints, plus the public reads in PUBLIC_READ_ACCESS. Left out on purpose: file
// downloads and exports, admin/session (testkart_whoami covers it), bank details / KYC and tax
// profiles, payment gateway records and settings, mandates, spin coupon codes, sign-in links,
// sessions, a reporter's IP address, and orders/promo-analytics (hundreds of KB per call).
const READ_ROUTES: Record<string, EndpointHandler> = {
  "admin/blog/posts/list": blogPostsList,
  "admin/blog/posts/get": blogPostsGet,
  "admin/blog/categories/list": blogCategoriesList,
  "admin/blog/comments/list": blogCommentsList,
  "admin/news/list": newsList,
  "admin/careers/list": careersList,
  "admin/careers/applications": careersApplications,
  "admin/content/dashboard": contentDashboard,
  "admin/content-reviews/list": contentReviewsList,
  "admin/content-preview/details": contentPreviewDetails,
  "admin/content-preview/questions": contentPreviewQuestions,
  "admin/dashboard/overview": dashboardOverview,
  "admin/dashboard/trends": dashboardTrends,
  "admin/stats": adminStats,
  "admin/students/list": studentsList,
  "admin/teachers/list": teachersList,
  "admin/deleted-accounts/list": deletedAccountsList,
  "admin/orders": ordersList,
  "admin/products/list": productsList,
  "admin/courses/list": coursesList,
  "admin/tests/list": testsList,
  "admin/live-tests/list": liveTestsList,
  "admin/bundles/list": bundlesList,
  "admin/exams/list": examsList,
  "admin/exam-categories/list": examCategoriesList,
  "admin/exam-content/list": examContentList,
  "admin/subscriptions/list": subscriptionsList,
  "admin/subscription-transactions/list": subscriptionTransactionsList,
  "admin/finance/summary": financeSummary,
  "admin/earnings/list": earningsList,
  "admin/withdrawals/list": withdrawalsList,
  "admin/student-withdrawals/list": studentWithdrawalsList,
  "admin/support/threads": supportThreads,
  "admin/contact-submissions/list": contactSubmissionsList,
  "admin/inquiries": inquiriesList,
  "admin/sales/contacts": salesContacts,
  "admin/sales/contacts/detail": salesContactDetail,
  "admin/sales/team": salesTeam,
  "admin/admins/list": adminsList,
  "admin/admins/options": adminsOptions,
  "admin/ai-connections": aiConnections,
  "admin/ai-questions/list": aiQuestionsList,
  "admin/ai-questions/stats": aiQuestionsStats,
  "admin/ai-usage/by-teacher": aiUsageByTeacher,
  "admin/ai-usage/logs": aiUsageLogs,
  "admin/ai-usage/summary": aiUsageSummary,
  "admin/blog/product-search": blogProductSearch,
  "admin/catalogue/dashboard": catalogueDashboard,
  "admin/custom-exam-names/list": customExamNamesList,
  "admin/custom-exam-names/duplicates": customExamNamesDuplicates,
  "admin/email-templates/list": emailTemplatesList,
  "admin/exam-dashboard/list": examDashboardList,
  "admin/exam-subjects/list": examSubjectsList,
  "admin/scripts/get": scriptsGet,
  "admin/settings/ai-provider": aiProviderSetting,
  "admin/settings/subscription": subscriptionSetting,
  "admin/static-pages/list": staticPagesList,
  "admin/subscription-plans/list": subscriptionPlansList,
  "admin/subscriptions/active-trials": subscriptionsActiveTrials,
  "admin/subscriptions/search-teachers": subscriptionsSearchTeachers,
  "admin/subscriptions/teacher-orders": subscriptionsTeacherOrders,
  "admin/subscriptions/trial-history": subscriptionsTrialHistory,
  "admin/support/thread/messages": supportThreadMessages,
  "admin/well-known/list": wellKnownList,
  "admin/current-affairs/list": currentAffairsList,
  "admin/current-affairs/get": currentAffairsGet,
  "admin/current-affairs/tags": currentAffairsTags,
  "admin/current-affairs/slug-check": currentAffairsSlugCheck,
  "admin/exam-news/list": examNewsList,
  "admin/exam-news/get": examNewsGet,
  "admin/exam-news/exams": examNewsExams,
  "admin/exam-news/slug-check": examNewsSlugCheck,
  "admin/glossary/list": glossaryList,
  "admin/glossary/get": glossaryGet,
  "admin/glossary/slug-check": glossarySlugCheck,
  "admin/govt-exams-calendar/list": calendarList,
  "admin/govt-exams-calendar/exam": calendarExam,
  "admin/govt-exams-calendar/content": calendarContent,
  "admin/govt-exams-calendar/draft": calendarDraft,
  "admin/govt-exams-calendar/meta": calendarMeta,
  "admin/govt-exams-calendar/log": calendarLog,
  "admin/govt-exams-calendar/news-posts": calendarNewsPosts,
  "admin/govt-exams-calendar/testkart-exams": calendarTestkartExams,
  "admin/govt-exams-calendar/testkart-pages": calendarTestkartPages,
  "admin/content-reports/list": contentReportsList,
  "admin/exams/featured-educators/list": featuredEducatorsList,
  "admin/exam-spotlights/config": examSpotlightsConfig,
  "admin/featured-listings/picks": featuredListingsPicks,
  "admin/content-reviews/bonus-claims": bonusClaims,
  "admin/content-reviews/exam-campaigns": examCampaigns,
  "admin/price-history/list": priceHistoryList,
  "admin/price-history/product": priceHistoryProduct,
  "admin/live-courses/list": liveCoursesList,
  "admin/live-courses/get": liveCoursesGet,
  "admin/live-courses/classes": liveCoursesClasses,
  "admin/live-courses/enrollments": liveCoursesEnrollments,
  "admin/live-lessons/bookings": liveLessonsBookings,
  "admin/live-lessons/calendar": liveLessonsCalendar,
  "admin/live-lessons/issues": liveLessonsIssues,
  "admin/live-lessons/session": liveLessonsSession,
  "admin/live-lessons/teachers": liveLessonsTeachers,
  "admin/masterclasses/list": masterclassesList,
  "admin/masterclasses/registrations": masterclassRegistrations,
  "admin/organizations/list": organizationsList,
  "admin/organizations/get": organizationsGet,
  "admin/teachers/account-overview": teacherAccountOverview,
  "admin/teachers/insights": teacherInsights,
  "admin/teachers/plan-limits": teacherPlanLimits,
  "admin/teachers/live-teaching/list": liveTeachingList,
  "admin/business-applications/list": businessApplicationsList,
  "admin/promo-codes/list": promoCodesList,
  "admin/subscriptions/billing": subscriptionsBilling,
  "admin/subscriptions/intro-offers": subscriptionsIntroOffers,
  "admin/subscriptions/rate-overview": subscriptionsRateOverview,
  "admin/finance/trends": financeTrends,
  "admin/affiliates/dashboard": affiliatesDashboard,
  "admin/analytics/search": searchAnalytics,
  "admin/autopilot/overview": autopilotOverview,
  "admin/autopilot/operations": autopilotOperations,
  "admin/autopilot/channel-stats": autopilotChannelStats,
  "admin/autopilot/copy-variants": autopilotCopyVariants,
  "admin/spin-win/campaigns": spinWinCampaigns,
  "admin/spin-win/campaign": spinWinCampaign,
  "admin/spin-win/analytics": spinWinAnalytics,
  "admin/settings/tcoins": tcoinsSetting,
  "exam-products/counts": examProductCounts,
};

// Public (non-admin) endpoints in READ_ROUTES, to the admin route whose access opens them on the
// connector. They carry no admin rule of their own, so without this they would never be listed.
const PUBLIC_READ_ACCESS: Record<string, string> = {
  // One exam's published product counts by examSlug - what decides whether its listing pages show.
  "exam-products/counts": "admin/exam-content/list",
};

/** The admin route whose permission rule gates a path. Admin paths gate themselves. */
function accessRoute(path: string): string {
  return PUBLIC_READ_ACCESS[path] ?? path;
}

const WRITE_ROUTES: Record<string, EndpointHandler> = {
  "admin/blog/posts/upsert": blogPostsUpsert,
  "admin/blog/posts/delete": blogPostsDelete,
  "admin/blog/categories/upsert": blogCategoriesUpsert,
  "admin/blog/categories/delete": blogCategoriesDelete,
  "admin/blog/comments/moderate": blogCommentsModerate,
  "admin/news/upsert": newsUpsert,
  "admin/news/delete": newsDelete,
  "admin/careers/create": careersCreate,
  "admin/careers/update": careersUpdate,
  "admin/careers/delete": careersDelete,
  "admin/careers/delete-application": careersDeleteApplication,
  "admin/exam-content/upsert": examContentUpsert,
  "admin/exam-content/publish": examContentPublish,
  "admin/exam-content/ready-for-review": examContentReadyForReview,
  "admin/exam-content/unpublish": examContentUnpublish,
  "admin/exam-content/delete": examContentDelete,
  "admin/content-reviews/review": contentReviewDecide,
  "admin/support/thread/reply": supportThreadReply,
  "admin/current-affairs/save": currentAffairsSave,
  "admin/current-affairs/status": currentAffairsStatus,
  "admin/current-affairs/duplicate": currentAffairsDuplicate,
  "admin/current-affairs/delete": currentAffairsDelete,
  "admin/exam-news/save": examNewsSave,
  "admin/exam-news/status": examNewsStatus,
  "admin/exam-news/delete": examNewsDelete,
  "admin/glossary/save": glossarySave,
  "admin/glossary/unpublish": glossaryUnpublish,
  "admin/glossary/delete": glossaryDelete,
  "admin/govt-exams-calendar/exam-save": calendarExamSave,
  "admin/govt-exams-calendar/exam-delete": calendarExamDelete,
  "admin/govt-exams-calendar/exam-verify": calendarExamVerify,
  "admin/govt-exams-calendar/deadline-extend": calendarDeadlineExtend,
  "admin/govt-exams-calendar/content-save": calendarContentSave,
  "admin/govt-exams-calendar/log-add": calendarLogAdd,
  "admin/govt-exams-calendar/log-delete": calendarLogDelete,
  "admin/govt-exams-calendar/publish": calendarPublish,
  "admin/exam-content/custom-page/create": customPageCreate,
  "admin/exam-content/custom-page/update": customPageUpdate,
  "admin/exam-content/custom-page/delete": customPageDelete,
  "admin/content-reports/update": contentReportUpdate,
};

export class McpToolError extends Error {}

// Bank and KYC fields never leave through the connector, whichever read carries them
// (the withdrawal lists join bank details in).
const REDACTED_KEYS: ReadonlySet<string> = new Set([
  "bankAccountNumber",
  "bankIfscCode",
  "bankUpiId",
  "upiId",
  "panNumber",
  "panCardImageBase64",
]);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value === null || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, inner]) => (REDACTED_KEYS.has(key) ? [] : [[key, redact(inner)]]))
  );
}

/** Session lifetime for the synthetic request. Long enough for one call, no more. */
const SESSION_TTL = "5m";

export async function loadAdmin(adminId: number): Promise<AdminProfile> {
  const row = await db
    .selectFrom("admins")
    .select([
      "id",
      "email",
      "fullName",
      "role",
      "avatarUrl",
      "avatarFileId",
      "bio",
      "isActive",
      "permissions",
    ])
    .where("id", "=", adminId)
    .executeTakeFirst();

  if (!row) throw new McpToolError("The admin account for this connection no longer exists.");
  if (row.isActive === false) throw new McpToolError("This admin account is inactive.");

  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    avatarUrl: row.avatarUrl,
    avatarFileId: row.avatarFileId,
    bio: row.bio,
    permissions: normalizeAdminPermissions(row.permissions),
  } as AdminProfile;
}

function assertPermitted(admin: AdminProfile, path: string): void {
  if (!canCallAdminApi(admin.permissions ?? [], accessRoute(path))) {
    throw new McpToolError(
      `Refused: your admin account does not have access to ${path}. An admin with "Admins and access" ` +
        "can tick that section for you in the admin panel under Settings."
    );
  }
}

async function buildRequest(
  admin: AdminProfile,
  path: string,
  init: { method: "GET" | "POST"; body?: unknown }
): Promise<Request> {
  const token = await createAdminSessionToken(admin, SESSION_TTL);
  const headers: Record<string, string> = {
    cookie: `admin_session=${token}`,
    "Content-Type": "application/json",
  };
  return new Request(`${SITE_ORIGIN}/_api/${path}`, {
    method: init.method,
    headers,
    // Endpoints read the body with superjson, which expects the { json: ... } envelope.
    ...(init.body === undefined ? {} : { body: JSON.stringify({ json: init.body }) }),
  });
}

async function run(handler: EndpointHandler, request: Request, label: string): Promise<unknown> {
  const response = await handler(request);
  const payload = unwrapEndpointPayload(await response.text());
  if (!response.ok) {
    throw new McpToolError(
      `${label} failed (${response.status}): ${extractEndpointError(payload) ?? "unknown error"}`
    );
  }
  return payload;
}

export function listReadRoutes(): string[] {
  return Object.keys(READ_ROUTES).sort();
}

/** Read paths this admin's permissions open. */
export function listPermittedReadRoutes(permissions: readonly string[]): string[] {
  return listReadRoutes().filter((path) => canCallAdminApi(permissions, accessRoute(path)));
}

export async function callRead(
  adminId: number,
  path: string,
  query?: Record<string, string | number | boolean>
): Promise<unknown> {
  const handler = READ_ROUTES[path];
  if (!handler) {
    throw new McpToolError(
      `Unknown read path "${path}". Available: ${listReadRoutes().join(", ")}`
    );
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) search.append(key, String(value));
  }
  // Reading a thread through the connector never clears the unread mark the support team works from.
  if (path === "admin/support/thread/messages") search.set("keepUnread", "true");
  const suffix = search.toString() ? `?${search.toString()}` : "";
  const admin = await loadAdmin(adminId);
  assertPermitted(admin, path);
  const request = await buildRequest(admin, `${path}${suffix}`, { method: "GET" });
  return redact(await run(handler, request, path));
}

export async function callWrite(
  adminId: number,
  routeKey: string,
  body: unknown
): Promise<unknown> {
  assertMcpWritable(routeKey);
  const handler = WRITE_ROUTES[routeKey];
  if (!handler) throw new McpToolError(`No handler registered for ${routeKey}.`);
  const admin = await loadAdmin(adminId);
  assertPermitted(admin, routeKey);
  const request = await buildRequest(admin, routeKey, { method: "POST", body });
  return run(handler, request, routeKey);
}
