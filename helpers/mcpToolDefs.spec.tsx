import { canCallAdminApi } from "./adminPermissions";
import {
  assertMcpWritable,
  contentReviewDecisionBody,
  isMcpDestructive,
  isMcpWritable,
  MCP_WRITE_ALLOWLIST,
  supportReplyBody,
} from "./mcpPolicy";

// mcpToolDefs pulls in the admin endpoints, and getAdminSession refuses to load without a JWT
// secret, so the module is imported once a placeholder secret is set.
type ToolDefsModule = typeof import("./mcpToolDefs");
type ToolsModule = typeof import("./mcpTools");

describe("admin MCP tool definitions", () => {
  let defs: ToolDefsModule;
  let tools: ToolsModule;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    defs = await import("./mcpToolDefs");
    tools = await import("./mcpTools");
  });

  const toolNames = (permissions: readonly string[]) =>
    defs.buildToolDefinitions(permissions).map((tool) => tool.name);

  it("routes every write tool through an allowlisted admin route", () => {
    for (const [name, route] of Object.entries(defs.TOOL_WRITE_ROUTES)) {
      expect(isMcpWritable(route)).withContext(name).toBe(true);
    }
    expect(Object.values(defs.TOOL_WRITE_ROUTES).sort()).toEqual([...MCP_WRITE_ALLOWLIST].sort());
  });

  it("exposes exam_content_ready_for_review with the exam content tools", () => {
    expect(defs.TOOL_WRITE_ROUTES.exam_content_ready_for_review).toBe("admin/exam-content/ready-for-review");
    expect(() => assertMcpWritable("admin/exam-content/ready-for-review")).not.toThrow();
    expect(isMcpDestructive("admin/exam-content/ready-for-review")).toBe(false);

    const withExamContent = toolNames(["exam_content"]);
    expect(withExamContent).toContain("exam_content_upsert");
    expect(withExamContent).toContain("exam_content_ready_for_review");
    expect(toolNames(["blog"])).not.toContain("exam_content_ready_for_review");

    const tool = defs.buildToolDefinitions(["exam_content"]).find((t) => t.name === "exam_content_ready_for_review");
    expect(tool?.inputSchema.required).toEqual(["examId", "pageType", "readyForReview"]);
  });

  it("offers content_review_decide only to admins with content reviews access", () => {
    expect(toolNames(["content_reviews"])).toContain("content_review_decide");
    expect(toolNames(["blog"])).not.toContain("content_review_decide");
    expect(toolNames([])).not.toContain("content_review_decide");
  });

  it("limits a review decision to approve or reject and drops every other field", () => {
    expect(
      contentReviewDecisionBody({ reviewId: 5, action: "approve", creditBonus: true, extra: 1 })
    ).toEqual({ reviewId: 5, action: "approve" });
    expect(contentReviewDecisionBody({ reviewId: 5, action: "reject", adminNotes: " Only 1 test. " })).toEqual({
      reviewId: 5,
      action: "reject",
      adminNotes: "Only 1 test.",
    });
    expect(() => contentReviewDecisionBody({ reviewId: 5, action: "reject", adminNotes: " " })).toThrow();
    expect(() => contentReviewDecisionBody({ reviewId: 5, action: "send_to_senior" })).toThrow();
    expect(() => contentReviewDecisionBody({ reviewId: "5", action: "approve" })).toThrow();
  });

  it("offers support_reply only to admins with support access", () => {
    expect(toolNames(["support"])).toContain("support_reply");
    expect(toolNames(["blog"])).not.toContain("support_reply");
  });

  it("sends a support reply as text only, tied to the newest message read", () => {
    expect(supportReplyBody({ threadId: 3, lastMessageId: 9, message: " Hello ", attachments: [{}] })).toEqual({
      threadId: 3,
      message: "Hello",
      lastMessageId: 9,
    });
    expect(() => supportReplyBody({ threadId: 3, message: "Hello" })).toThrow();
    expect(() => supportReplyBody({ threadId: 3, lastMessageId: 9, message: "  " })).toThrow();
    expect(() => supportReplyBody({ threadId: 3, lastMessageId: 9, message: "x".repeat(4001) })).toThrow();
  });

  it("opens each site content section's tools and reads with that section alone", () => {
    const sections: [string, string, string][] = [
      ["current_affairs", "current_affairs_save", "admin/current-affairs/get"],
      ["exam_news", "exam_news_save", "admin/exam-news/get"],
      ["glossary", "glossary_save", "admin/glossary/get"],
      ["govt_exams_calendar", "exams_calendar_publish", "admin/govt-exams-calendar/exam"],
      ["content_reports", "content_report_update", "admin/content-reports/list"],
      ["exam_content", "exam_custom_page_create", "admin/exam-content/list"],
    ];
    for (const [section, tool, path] of sections) {
      expect(toolNames([section])).withContext(section).toContain(tool);
      expect(tools.listPermittedReadRoutes([section])).withContext(section).toContain(path);
      expect(toolNames(["blog"])).withContext(section).not.toContain(tool);
      expect(tools.listPermittedReadRoutes(["blog"])).withContext(section).not.toContain(path);
    }
  });

  it("asks for confirmation on every delete tool", () => {
    for (const [name, route] of Object.entries(defs.TOOL_WRITE_ROUTES)) {
      if (name.endsWith("_delete")) expect(isMcpDestructive(route)).withContext(name).toBe(true);
    }
  });

  it("never lists sign-in, bank, tax, gateway or coupon code reads", () => {
    const withheld = /session|login-links|bank-details|tax-profiles|payment|mandates|coupon|export|invoice|reporter|pan-image/;
    expect(tools.listReadRoutes().filter((path) => withheld.test(path) && path !== "admin/live-lessons/session")).toEqual([]);
  });

  it("lists exam-products/counts only for admins with exam content access", () => {
    expect(tools.listReadRoutes()).toContain("exam-products/counts");
    expect(tools.listPermittedReadRoutes(["exam_content"])).toContain("exam-products/counts");
    expect(tools.listPermittedReadRoutes(["blog"])).not.toContain("exam-products/counts");
    expect(tools.listPermittedReadRoutes([])).not.toContain("exam-products/counts");
  });

  it("only lists read paths the admin's access opens", () => {
    for (const path of tools.listPermittedReadRoutes(["blog"])) {
      expect(canCallAdminApi(["blog"], path)).withContext(path).toBe(true);
    }
  });

  it("no longer says exam content is rendered without sanitising", () => {
    expect(defs.SERVER_INSTRUCTIONS).not.toContain("without sanitising");
    expect(defs.SERVER_INSTRUCTIONS).toContain("sanitised on render");
    const upsert = defs.buildToolDefinitions(["exam_content"]).find((t) => t.name === "exam_content_upsert");
    expect(JSON.stringify(upsert)).not.toContain("without sanitising");
  });
});
