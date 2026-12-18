/**
 * What the MCP connector may reach on the admin API.
 *
 * Reads cover the admin surfaces exposed by the read tool; writes are limited to content.
 * The older testkart-admin Claude Code plugin (shared/policy.mjs) allows a smaller set of its own.
 */

export const MCP_WRITE_ALLOWLIST = [
  "admin/blog/posts/upsert",
  "admin/blog/posts/delete",
  "admin/blog/categories/upsert",
  "admin/blog/categories/delete",
  "admin/blog/comments/moderate",
  "admin/news/upsert",
  "admin/news/delete",
  "admin/careers/create",
  "admin/careers/update",
  "admin/careers/delete",
  "admin/careers/delete-application",
  "admin/exam-content/upsert",
  "admin/exam-content/publish",
  "admin/exam-content/ready-for-review",
  "admin/exam-content/unpublish",
  "admin/exam-content/delete",
  "admin/exam-content/custom-page/create",
  "admin/exam-content/custom-page/update",
  "admin/exam-content/custom-page/delete",
  "admin/current-affairs/save",
  "admin/current-affairs/status",
  "admin/current-affairs/duplicate",
  "admin/current-affairs/delete",
  "admin/exam-news/save",
  "admin/exam-news/status",
  "admin/exam-news/delete",
  "admin/glossary/save",
  "admin/glossary/unpublish",
  "admin/glossary/delete",
  "admin/govt-exams-calendar/exam-save",
  "admin/govt-exams-calendar/exam-delete",
  "admin/govt-exams-calendar/exam-verify",
  "admin/govt-exams-calendar/deadline-extend",
  "admin/govt-exams-calendar/content-save",
  "admin/govt-exams-calendar/log-add",
  "admin/govt-exams-calendar/log-delete",
  "admin/govt-exams-calendar/publish",
  "admin/content-reports/update",
  "admin/content-reviews/review",
  "admin/support/thread/reply",
] as const;

export const MCP_DESTRUCTIVE = [
  "admin/blog/posts/delete",
  "admin/blog/categories/delete",
  "admin/news/delete",
  "admin/careers/delete",
  "admin/careers/delete-application",
  "admin/exam-content/delete",
  "admin/exam-content/custom-page/delete",
  "admin/current-affairs/delete",
  "admin/exam-news/delete",
  "admin/glossary/delete",
  "admin/govt-exams-calendar/exam-delete",
  "admin/govt-exams-calendar/log-delete",
] as const;

const WRITE_SET: ReadonlySet<string> = new Set(MCP_WRITE_ALLOWLIST);
const DESTRUCTIVE_SET: ReadonlySet<string> = new Set(MCP_DESTRUCTIVE);

export class McpPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpPolicyError";
  }
}

export function isMcpWritable(routeKey: string): boolean {
  return WRITE_SET.has(routeKey);
}

export function isMcpDestructive(routeKey: string): boolean {
  return DESTRUCTIVE_SET.has(routeKey);
}

/** Throw unless routeKey is an allowlisted content write. */
export function assertMcpWritable(routeKey: string): void {
  if (!WRITE_SET.has(routeKey)) {
    throw new McpPolicyError(
      `Refused: ${routeKey} is outside the connector's write scope. Writes are limited to blog ` +
        "and knowledge-base posts, categories, comments, news, careers, exam content pages, " +
        "current affairs, exam news, the glossary, the government exams calendar, content reports, " +
        "content review decisions and support replies."
    );
  }
}

/** The review decisions the connector may make. The endpoint accepts more; the rest stay in the admin panel. */
export const MCP_REVIEW_ACTIONS = ["approve", "reject"] as const;

/**
 * The endpoint body for a content_review_decide call. Built field by field so that nothing else
 * the endpoint takes (crediting a bonus, senior approval) can be passed through the connector.
 */
export function contentReviewDecisionBody(args: Record<string, unknown>) {
  const { reviewId, adminNotes } = args;
  const action = MCP_REVIEW_ACTIONS.find((allowed) => allowed === args.action);
  if (typeof reviewId !== "number" || !Number.isInteger(reviewId) || reviewId < 1) {
    throw new McpPolicyError("Refused: reviewId must be the id of a review on admin/content-reviews/list.");
  }
  if (!action) {
    throw new McpPolicyError('Refused: action must be "approve" or "reject". Other decisions stay in the admin panel.');
  }
  const notes = typeof adminNotes === "string" ? adminNotes.trim() : "";
  if (action === "reject" && !notes) {
    throw new McpPolicyError("Refused: adminNotes is required to reject, because the teacher is emailed the reason.");
  }
  return { reviewId, action, ...(notes ? { adminNotes: notes } : {}) };
}

export const MCP_SUPPORT_REPLY_MAX_LENGTH = 4000;

/** The endpoint body for a support_reply call. Text only: files stay in the admin panel. */
export function supportReplyBody(args: Record<string, unknown>) {
  const { threadId, lastMessageId } = args;
  const message = typeof args.message === "string" ? args.message.trim() : "";
  if (typeof threadId !== "number" || !Number.isInteger(threadId) || threadId < 1) {
    throw new McpPolicyError("Refused: threadId must be the id of a thread on admin/support/threads.");
  }
  if (typeof lastMessageId !== "number" || !Number.isInteger(lastMessageId) || lastMessageId < 1) {
    throw new McpPolicyError("Refused: lastMessageId must be the id of the newest message in the thread. Read the thread first.");
  }
  if (!message) throw new McpPolicyError("Refused: message is required.");
  if (message.length > MCP_SUPPORT_REPLY_MAX_LENGTH) {
    throw new McpPolicyError(`Refused: message is longer than ${MCP_SUPPORT_REPLY_MAX_LENGTH} characters.`);
  }
  return { threadId, message, lastMessageId };
}

export function describeMcpScope() {
  return {
    read: "Reads cover the admin surfaces exposed by the testkart_read tool.",
    write: [...MCP_WRITE_ALLOWLIST].sort(),
    requiresConfirmation: [...MCP_DESTRUCTIVE].sort(),
    contentEdit:
      "content_edit changes teacher courses, test series, live tests, study notes and bundles " +
      "with the admin panel editor's actions; content_edit_actions lists them.",
  };
}
