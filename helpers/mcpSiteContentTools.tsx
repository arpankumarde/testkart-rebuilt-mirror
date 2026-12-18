/**
 * Admin connector tools for current affairs, exam news, the glossary, the government exams calendar,
 * custom exam pages and content reports. Bodies are completed by helpers/mcpContentDrafts.
 */

import { CONTENT_REPORT_STATUS_VALUES } from "./contentReportTypes";
import { CUSTOM_PAGE_LABEL_MAX, CUSTOM_PAGE_SLUG_MAX } from "./examContentTypes";
import {
  GEC_BLOCKS,
  GEC_CATEGORIES,
  GEC_DATE_STATUSES,
  GEC_EVENT_TYPES,
  GEC_RECORD_TYPES,
  GEC_STATUSES,
  GEC_VERIFICATIONS,
} from "./gecModel";
import { GLOSSARY_CATEGORY_VALUES, GLOSSARY_STATUS_VALUES } from "./glossaryMeta";
import type { ToolDefinition } from "./mcpServer";

type JsonSchema = Record<string, unknown>;

export const CONFIRM_PROPERTY = {
  confirm: {
    type: "boolean",
    const: true,
    description:
      "Must be true. Set it only after showing the user the exact record and receiving explicit approval to delete it.",
  },
};

export const idDelete = (what: string, extra = ""): ToolDefinition["inputSchema"] => ({
  type: "object",
  properties: {
    id: { type: "integer", minimum: 1, description: `Id of the ${what} to delete.${extra}` },
    ...CONFIRM_PROPERTY,
  },
  required: ["id", "confirm"],
  additionalProperties: false,
});

const values = <T extends string>(options: readonly { value: T }[]) => options.map((option) => option.value);

const text = (maxLength: number, description?: string): JsonSchema => ({
  type: ["string", "null"],
  maxLength,
  ...(description ? { description } : {}),
});

const list = (properties: JsonSchema, description: string, required: string[] = []): JsonSchema => ({
  type: "array",
  description,
  items: { type: "object", properties, required, additionalProperties: false },
});

const DAY = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };

const nullableEnum = (options: readonly string[], description: string): JsonSchema => ({
  type: ["string", "null"],
  enum: [...options, null],
  description,
});

const SAVE_ID = {
  id: {
    type: "integer",
    minimum: 1,
    description: "Omit to create. Provide to update: fields you leave out keep their value, null clears one.",
  },
};

const DRAFT_STATUS = (statusTool: string): JsonSchema => ({
  type: "string",
  enum: ["draft", "scheduled"],
  description:
    'New ones start as "draft". "scheduled" puts it live by itself at publishAt, so confirm the time with ' +
    `the user. Omit when editing. Publishing and taking down go through ${statusTool}.`,
});

const PUBLISH_AT = {
  type: "string",
  description: 'India time as "YYYY-MM-DDTHH:mm". Required, and in the future, when status is "scheduled".',
};

const SLUG = text(255, "Made from the title when blank. Changing it on a live page changes its URL.");

const AUTHOR = {
  type: ["integer", "null"],
  description: "Admin id shown as the author, from admin/admins/options. A new one defaults to you.",
};

const IMAGE_URL = text(2000, "A full https URL of an image already online. Files cannot be uploaded here.");

const SOURCES = list(
  { name: text(160, "Blank uses the site's name."), url: text(2000) },
  "Links the facts come from. Replaces the whole list."
);

const CORRECTIONS = list(
  { date: DAY, note: text(2000) },
  "Corrections shown to readers on the page. Replaces the whole list.",
  ["date", "note"]
);

const HTML = "HTML, sanitised on save: h2, h3, p, ul, ol, li, strong, em, tables and https links.";

const TAGS = list(
  { kind: { type: "string", enum: ["topic", "exam", "syllabus"] }, name: { type: "string", maxLength: 80 } },
  "Existing tags are on admin/current-affairs/tags; a new name creates a tag. Replaces the whole list.",
  ["kind", "name"]
);

const CURRENT_AFFAIRS_PROPERTIES: JsonSchema = {
  ...SAVE_ID,
  contentType: {
    type: "string",
    enum: ["daily_digest", "weekly_digest", "monthly_digest", "editorial_analysis", "individual_item"],
    description:
      "Required to create. The admin editor now makes only the three digests; the other two are older types.",
  },
  title: { type: "string", maxLength: 255 },
  slug: SLUG,
  digestDate: {
    ...DAY,
    description:
      "The day a daily digest covers. For weekly and monthly digests any day in the period works. One live " +
      "digest per type, language and period.",
  },
  language: { type: "string", enum: ["en", "hi"], description: "Defaults to en." },
  status: DRAFT_STATUS("current_affairs_status"),
  publishAt: PUBLISH_AT,
  authorId: AUTHOR,
  summary: text(600),
  atAGlance: { type: "array", items: { type: "string", maxLength: 300 }, description: "Short plain-text key lines." },
  items: list(
    {
      slug: {
        type: "string",
        description: "The story's URL as read. Send it back on every existing story so its link keeps working; omit on new ones.",
      },
      headline: { type: "string", maxLength: 300 },
      keyPoints: { type: "string", description: `The story itself. ${HTML} Needed to publish.` },
      whyInNews: text(5000, "Plain text."),
      background: text(40000, HTML),
      imageUrl: IMAGE_URL,
      imageFileId: text(500, "Send back as read when keeping an image."),
      imageAlt: text(300, "Needed to publish when there is an image."),
      imageCredit: text(200),
      tags: TAGS,
      sources: SOURCES,
    },
    "The news stories, up to 40; a daily digest usually has 8 to 12. This replaces the whole list and blanks " +
      "anything missing from a story, so read the post and send every story back whole. Each needs a source link to publish.",
    ["headline"]
  ),
  body: text(200000, `Introduction or analysis. ${HTML}`),
  quiz: {
    type: ["object", "null"],
    description: "The quiz, sent whole. null removes it.",
    properties: {
      title: { type: "string", maxLength: 200 },
      questions: list(
        {
          question: { type: "string", maxLength: 2000 },
          options: { type: "array", minItems: 4, maxItems: 4, items: { type: "string", maxLength: 500 } },
          correctOption: { type: "integer", minimum: 0, maximum: 3, description: "Position of the right option, from 0." },
          explanation: { type: "string", maxLength: 5000 },
          tags: TAGS,
        },
        "Up to 50 questions.",
        ["question", "options", "correctOption", "explanation"]
      ),
    },
    required: ["title", "questions"],
    additionalProperties: false,
  },
  tags: TAGS,
  sources: SOURCES,
  relatedIds: { type: "array", maxItems: 12, items: { type: "integer" }, description: "Ids of related posts." },
  corrections: CORRECTIONS,
  coverImageUrl: IMAGE_URL,
  coverImageAlt: text(300, "Needed to publish when there is a cover image."),
  coverImageCredit: text(200),
  seoTitle: text(120),
  seoDescription: text(320),
  ogImageUrl: IMAGE_URL,
};

const EXAM_NEWS_PROPERTIES: JsonSchema = {
  ...SAVE_ID,
  newsType: {
    type: "string",
    enum: ["notification", "admit_card", "result", "answer_key", "syllabus", "cut_off", "date_change"],
    description: "Required to create.",
  },
  title: { type: "string", maxLength: 255 },
  slug: SLUG,
  examId: { type: ["integer", "null"], description: "The Testkart exam it is about; search admin/exam-news/exams." },
  summary: text(600, "One or two lines under the headline. Needed to publish."),
  body: text(200000, `The story. ${HTML} Needed to publish.`),
  status: DRAFT_STATUS("exam_news_status"),
  publishAt: PUBLISH_AT,
  authorId: AUTHOR,
  keyDates: list(
    {
      eventName: { type: "string", maxLength: 200 },
      startDate: text(120),
      endDate: text(120),
      examDate: text(120),
      resultDate: text(120),
      note: text(300),
    },
    'The key dates table, up to 30 rows. Dates are shown as written, e.g. "23 October 2026" or "To be announced"; ' +
      "each row needs at least one. Replaces the whole list.",
    ["eventName"]
  ),
  officialSourceName: text(160),
  officialSourceUrl: text(2000, "Link to the official notice."),
  sources: SOURCES,
  corrections: CORRECTIONS,
  heroImageUrl: IMAGE_URL,
  heroImageAlt: text(300, "Needed to publish when there is an image."),
  heroImageCredit: text(200),
  seoTitle: text(120),
  seoDescription: text(320),
  ogTitle: text(120),
  ogDescription: text(320),
  ogImageUrl: IMAGE_URL,
  canonicalUrl: text(2000, "Only when the original is on another page."),
};

const GLOSSARY_PROPERTIES: JsonSchema = {
  ...SAVE_ID,
  term: { type: "string", maxLength: 120 },
  slug: text(160, "Made from the term when blank. Changing it on a live term changes its URL."),
  category: { type: "string", enum: [...GLOSSARY_CATEGORY_VALUES] },
  definition: { type: "string", maxLength: 300, description: "One line of plain text." },
  explanationHeading: text(200, 'Blank shows "What is <term>?".'),
  explanationFirst: text(20000, `First paragraph. ${HTML}`),
  explanationSecond: text(20000, `Second paragraph. ${HTML}`),
  extraHeading: text(200, "Goes together with extraBody; both are optional."),
  extraBody: text(20000, HTML),
  productText: text(400, "The sentence leading to the product link."),
  productUrl: text(300, "A path on this site, e.g. /sell/mock-test."),
  productLabel: text(120),
  relatedTermIds: {
    type: "array",
    maxItems: 3,
    items: { type: "integer" },
    description: "Exactly three different terms are needed to publish.",
  },
  seoTitle: text(120),
  seoDescription: text(320),
  canonicalUrl: text(2000, "A https://testkart.in link. Blank uses the term's own page."),
  status: {
    type: "string",
    enum: [...GLOSSARY_STATUS_VALUES],
    description: '"published" puts it live at once: confirm with the user first. Omit when editing.',
  },
};

const CALENDAR_LINK = text(500, "A full URL, or a path starting with /.");

const STATUS_OVERRIDE = nullableEnum(values(GEC_STATUSES), "Leave null to work the status out from the dates.");

const LISTING = { type: "string", enum: ["auto", "include", "exclude"] };

const CALENDAR_EXAM_PROPERTIES: JsonSchema = {
  ...SAVE_ID,
  recordType: {
    type: "string",
    enum: values(GEC_RECORD_TYPES),
    description: 'Required to create. "recruitment" records show only through their dates, not in the category table.',
  },
  category: { type: "string", enum: values(GEC_CATEGORIES), description: "Required to create." },
  name: { type: "string", maxLength: 200 },
  conductingBody: { type: "string", maxLength: 80 },
  tableName: text(200, "Name in the category table when it differs."),
  shortName: text(120),
  testkartExamId: { type: ["integer", "null"], description: "Search admin/govt-exams-calendar/testkart-exams with q." },
  newsPostId: {
    type: ["integer", "null"],
    description: "Published exam news story the name links to; search admin/govt-exams-calendar/news-posts with q.",
  },
  noticeNumber: text(60),
  postsDescription: text(300),
  vacancies: { type: ["integer", "null"], minimum: 0 },
  postName: text(200),
  officialUrl: CALENDAR_LINK,
  notificationUrl: CALENDAR_LINK,
  applyUrl: CALENDAR_LINK,
  statusOverride: STATUS_OVERRIDE,
  statusLabel: text(60, "Custom wording; needs a statusOverride."),
  keywords: text(300),
  cellOverrides: {
    type: "object",
    additionalProperties: { type: "string", maxLength: 300 },
    description: "Fixed text for cells of the category table, by column key. Replaces the stored set.",
  },
  sortOrder: { type: "integer", minimum: 0 },
  isHidden: { type: "boolean", description: "Keeps the record off the public page." },
  verification: { type: "string", enum: values(GEC_VERIFICATIONS) },
  sourceNote: text(1000, "Internal."),
  reviewNote: text(1000, "Internal."),
  events: list(
    {
      id: { type: "integer", description: "The date's id to edit it. Omit to add one." },
      type: { type: "string", enum: values(GEC_EVENT_TYPES) },
      dateStatus: {
        type: "string",
        enum: values(GEC_DATE_STATUSES),
        description: '"confirmed" only with an official notice. "tba" takes a dateLabel and no startDate.',
      },
      startDate: { ...DAY, type: ["string", "null"] },
      endDate: { ...DAY, type: ["string", "null"] },
      dateLabel: text(120),
      title: text(200),
      stage: text(80),
      mode: text(40),
      statusOverride: STATUS_OVERRIDE,
      listingOverride: LISTING,
      concludedOverride: LISTING,
      watchNext: text(300),
      resultStatus: text(120),
      resultUrl: CALENDAR_LINK,
      sourceUrl: CALENDAR_LINK,
      notes: text(1000, "Internal."),
    },
    "Only the dates to add or edit; the others stay. A new date needs type and dateStatus."
  ),
  removeEventIds: {
    type: "array",
    items: { type: "integer" },
    description: "Ids of dates to delete, once the user has approved.",
  },
};

const CALENDAR_BLOCK_PARTS = GEC_BLOCKS.filter((block) => block.keys.length > 0)
  .map((block) => `${block.key} (${block.keys.map((key) => (key.startsWith("sections.") ? "section" : key)).join(", ")})`)
  .join("; ");

const statusTool = (name: string, what: string, readPath: string): ToolDefinition => ({
  name,
  description:
    `Publish, unpublish, archive or restore ${what}. "publish" goes live now, even if it was scheduled, and is ` +
    `refused with a list of what is missing when it is incomplete. "unpublish" returns it to draft, "archive" ` +
    `takes it down and files it away, "restore" brings an archived one back as a draft. Read it on ${readPath} ` +
    "and confirm with the user first.",
  inputSchema: {
    type: "object",
    properties: {
      id: { type: "integer", minimum: 1 },
      action: { type: "string", enum: ["publish", "unpublish", "archive", "restore"] },
    },
    required: ["id", "action"],
    additionalProperties: false,
  },
  annotations: { destructiveHint: true, idempotentHint: true },
});

const saveInput = (properties: JsonSchema, required: string[] = []): JsonSchema => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const DELETES = { destructiveHint: true, idempotentHint: false };

const CUSTOM_PAGE_SLUG = {
  type: "string",
  maxLength: CUSTOM_PAGE_SLUG_MAX,
  pattern: "^[a-z0-9]+(-[a-z0-9]+)*$",
};

const CUSTOM_PAGE_LABEL = {
  type: "string",
  minLength: 1,
  maxLength: CUSTOM_PAGE_LABEL_MAX,
  description: "Name shown in the exam's navigation.",
};

const EXAM_ID = { type: "integer", minimum: 1 };

export const SITE_CONTENT_TOOLS: ToolDefinition[] = [
  {
    name: "current_affairs_save",
    description:
      "Create or edit a current affairs post: a daily, weekly or monthly digest with its stories and quiz. " +
      "New posts are drafts. On an existing post only the fields you send change, but each list you send " +
      "replaces the stored one, so read admin/current-affairs/get with id first. Edits to a published post are live at once.",
    inputSchema: saveInput(CURRENT_AFFAIRS_PROPERTIES),
  },
  statusTool("current_affairs_status", "a current affairs post", "admin/current-affairs/get"),
  {
    name: "current_affairs_duplicate",
    description: "Copy a current affairs post into a new draft and return the new id.",
    inputSchema: saveInput({ id: { type: "integer", minimum: 1 } }, ["id"]),
  },
  {
    name: "current_affairs_delete",
    description:
      "Permanently delete a current affairs post with its stories and quiz. A published or scheduled one must " +
      "be unpublished or archived first; archiving is usually enough.",
    inputSchema: idDelete("current affairs post"),
    annotations: DELETES,
  },
  {
    name: "exam_news_save",
    description:
      "Create or edit an exam news story (notification, admit card, result, answer key, date change and so on) " +
      "at /exam-news/<slug>. This is not press coverage of Testkart, which is news_upsert. New stories are " +
      "drafts. On an existing story only the fields you send change, but each list you send replaces the stored " +
      "one, so read admin/exam-news/get with id first. Edits to a published story are live at once.",
    inputSchema: saveInput(EXAM_NEWS_PROPERTIES),
  },
  statusTool("exam_news_status", "an exam news story", "admin/exam-news/get"),
  {
    name: "exam_news_delete",
    description:
      "Permanently delete an exam news story. A published or scheduled one must be unpublished or archived " +
      "first; archiving is usually enough.",
    inputSchema: idDelete("exam news story"),
    annotations: DELETES,
  },
  {
    name: "glossary_save",
    description:
      "Create or edit a glossary term at /glossary/<slug>. On an existing term only the fields you send change. " +
      "Edits to a published term are live at once. A draft needs term, category and definition; publishing also " +
      "needs both explanation paragraphs, the product text, link and label, and three related terms.",
    inputSchema: saveInput(GLOSSARY_PROPERTIES),
  },
  {
    name: "glossary_unpublish",
    description: "Take a glossary term off the public site and keep it as a draft. Confirm with the user first.",
    inputSchema: saveInput({ id: { type: "integer", minimum: 1 } }, ["id"]),
    annotations: { destructiveHint: true, idempotentHint: true },
  },
  {
    name: "glossary_delete",
    description:
      "Permanently delete a glossary term, published or not, and its place in other terms' related lists. To " +
      "only hide it use glossary_unpublish.",
    inputSchema: idDelete("glossary term"),
    annotations: DELETES,
  },
  {
    name: "exams_calendar_exam_save",
    description:
      "Create or edit one record of the government exams calendar with its dates. Only what you send changes; " +
      "read admin/govt-exams-calendar/exam with id for the ids of its dates. Saves the calendar's draft: " +
      "visitors see it after exams_calendar_publish.",
    inputSchema: saveInput(CALENDAR_EXAM_PROPERTIES),
  },
  {
    name: "exams_calendar_exam_delete",
    description: "Permanently delete a calendar record and all its dates. To only hide it, save it with isHidden true.",
    inputSchema: idDelete("calendar record"),
    annotations: DELETES,
  },
  {
    name: "exams_calendar_exams_verify",
    description: "Mark calendar records verified, unverified or needing an update, after checking them against the official source.",
    inputSchema: saveInput(
      {
        ids: { type: "array", minItems: 1, maxItems: 200, items: { type: "integer" } },
        verification: { type: "string", enum: values(GEC_VERIFICATIONS) },
      },
      ["ids", "verification"]
    ),
    annotations: { idempotentHint: true },
  },
  {
    name: "exams_calendar_deadline_extend",
    description:
      "Move a record's application deadline to a later date and mark it extended. Saves the draft: visitors see it " +
      "after exams_calendar_publish.",
    inputSchema: saveInput(
      {
        eventId: { type: "integer", minimum: 1, description: "Id of the record's application_deadline date." },
        date: { ...DAY, description: "The new last date." },
        label: text(120, "Wording to show instead of the date."),
      },
      ["eventId", "date"]
    ),
  },
  {
    name: "exams_calendar_page_save",
    description:
      "Edit one block of the /govt-exams-calendar page's own text, such as the hero, a section's heading or the " +
      "FAQs. Read admin/govt-exams-calendar/content first. Saves the draft: visitors see it after exams_calendar_publish.",
    inputSchema: saveInput(
      {
        block: { type: "string", enum: GEC_BLOCKS.filter((block) => block.keys.length > 0).map((block) => block.key) },
        content: {
          type: "object",
          description:
            "The block's parts to change, by name. An object part is patched field by field; a list part (chips, " +
            "bodies, cycle, faqs, related, or items in sources) is replaced, so send every row back with its id. " +
            `"section" holds title, navLabel, intro and note. Parts by block: ${CALENDAR_BLOCK_PARTS}.`,
        },
      },
      ["block", "content"]
    ),
  },
  {
    name: "exams_calendar_log_add",
    description: "Add a note to the calendar's update log.",
    inputSchema: saveInput(
      {
        summary: { type: "string", minLength: 1, maxLength: 600 },
        logDate: DAY,
        section: { type: "string", maxLength: 120, description: 'Part of the page it is about. Defaults to "General".' },
        isPublic: { type: "boolean", description: "Show it in the public update log after the next publish. Defaults to false." },
      },
      ["summary", "logDate"]
    ),
  },
  {
    name: "exams_calendar_log_delete",
    description: "Permanently delete a manual note from the calendar's update log. Automatic entries cannot be deleted.",
    inputSchema: idDelete("log note", " From admin/govt-exams-calendar/log."),
    annotations: DELETES,
  },
  {
    name: "exams_calendar_publish",
    description:
      "Publish the government exams calendar. This puts every pending change live, including other admins' " +
      "edits: read admin/govt-exams-calendar/meta, show the user its pendingSummary and confirm first.",
    inputSchema: saveInput({
      summary: { type: "string", maxLength: 1000, description: "Internal note on what changed." },
      addToPublicLog: { type: "boolean", description: "Add publicText to the page's update log. Defaults to false." },
      publicText: { type: "string", maxLength: 600, description: "Required when addToPublicLog is true." },
    }),
    annotations: { destructiveHint: true },
  },
  {
    name: "exam_custom_page_create",
    description:
      "Add a custom page to an exam. It starts empty and unpublished: write it with exam_content_upsert and " +
      "pageType custom:<slug>, then exam_content_publish.",
    inputSchema: saveInput(
      {
        examId: EXAM_ID,
        label: CUSTOM_PAGE_LABEL,
        slug: { ...CUSTOM_PAGE_SLUG, description: "Its URL, /exams/<examSlug>/<slug>. Built-in section names are taken." },
      },
      ["examId", "label", "slug"]
    ),
  },
  {
    name: "exam_custom_page_update",
    description: "Rename an exam's custom page, or move it to a new URL with newSlug. Moving a published page breaks its old link.",
    inputSchema: saveInput(
      {
        examId: EXAM_ID,
        slug: { ...CUSTOM_PAGE_SLUG, description: "The page's current slug." },
        label: CUSTOM_PAGE_LABEL,
        newSlug: { ...CUSTOM_PAGE_SLUG, description: "Only to change the URL." },
      },
      ["examId", "slug", "label"]
    ),
  },
  {
    name: "exam_custom_page_delete",
    description:
      "Permanently delete an exam's custom page with its draft and live copy. To only hide it use exam_content_unpublish.",
    inputSchema: saveInput(
      { examId: EXAM_ID, slug: { ...CUSTOM_PAGE_SLUG, description: "The page's slug." }, ...CONFIRM_PROPERTY },
      ["examId", "slug", "confirm"]
    ),
    annotations: DELETES,
  },
  {
    name: "content_report_update",
    description:
      "Set the status of a visitor's report of a mistake, or its internal notes. Fix the page itself with that " +
      "content's own tool before marking the report resolved.",
    inputSchema: saveInput(
      {
        id: { type: "integer", minimum: 1 },
        status: { type: "string", enum: [...CONTENT_REPORT_STATUS_VALUES] },
        adminNotes: { type: "string", maxLength: 5000, description: "Replaces the stored notes." },
      },
      ["id"]
    ),
    annotations: { idempotentHint: true },
  },
];

/** Tool name to the admin route it writes through. */
export const SITE_CONTENT_ROUTES: Record<string, string> = {
  current_affairs_save: "admin/current-affairs/save",
  current_affairs_status: "admin/current-affairs/status",
  current_affairs_duplicate: "admin/current-affairs/duplicate",
  current_affairs_delete: "admin/current-affairs/delete",
  exam_news_save: "admin/exam-news/save",
  exam_news_status: "admin/exam-news/status",
  exam_news_delete: "admin/exam-news/delete",
  glossary_save: "admin/glossary/save",
  glossary_unpublish: "admin/glossary/unpublish",
  glossary_delete: "admin/glossary/delete",
  exams_calendar_exam_save: "admin/govt-exams-calendar/exam-save",
  exams_calendar_exam_delete: "admin/govt-exams-calendar/exam-delete",
  exams_calendar_exams_verify: "admin/govt-exams-calendar/exam-verify",
  exams_calendar_deadline_extend: "admin/govt-exams-calendar/deadline-extend",
  exams_calendar_page_save: "admin/govt-exams-calendar/content-save",
  exams_calendar_log_add: "admin/govt-exams-calendar/log-add",
  exams_calendar_log_delete: "admin/govt-exams-calendar/log-delete",
  exams_calendar_publish: "admin/govt-exams-calendar/publish",
  exam_custom_page_create: "admin/exam-content/custom-page/create",
  exam_custom_page_update: "admin/exam-content/custom-page/update",
  exam_custom_page_delete: "admin/exam-content/custom-page/delete",
  content_report_update: "admin/content-reports/update",
};
