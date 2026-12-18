/**
 * Turns the admin connector's save calls into the full documents the admin endpoints take.
 *
 * The current affairs, exam news, glossary and exams calendar endpoints replace the whole record, as
 * the admin editors send it. A connector call sends only what changes, so the stored record is read
 * first and the call is laid over it: a field left out keeps its value, and null clears it.
 */

import type { InputType as CurrentAffairsInput } from "../endpoints/admin/current-affairs/save_POST.schema";
import type { InputType as ExamNewsInput } from "../endpoints/admin/exam-news/save_POST.schema";
import type { InputType as GlossaryInput } from "../endpoints/admin/glossary/save_POST.schema";
import { emptyGecEvent, emptyGecExam, gecExamToInput, type GecEventInput, type GecExamInput } from "./gecExamInput";
import { GEC_BLOCK_KEYS, gecBlock, gecNewId, type GecExam, type GecPageContent } from "./gecModel";
import { McpPolicyError } from "./mcpPolicy";

type Row = Record<string, unknown>;

const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

const refuse = (message: string) => new McpPolicyError(`Refused: ${message}`);

/** Fields the read endpoints add to a record. Sent back with it, they are ignored rather than refused. */
const READ_ONLY_FIELDS: ReadonlySet<string> = new Set([
  "previousSlugs",
  "publishedAt",
  "firstPublishedAt",
  "archivedAt",
  "createdAt",
  "updatedAt",
  "authorName",
  "createdByName",
  "updatedByName",
  "related",
  "examName",
  "examSlug",
  "relatedTerms",
  "usedByCount",
  "slug",
  "sortOrder",
  "testkartExam",
  "newsPost",
  "verifiedAt",
]);

/** `args` over `base` over `defaults`. The keys of `defaults` are the only ones accepted. */
function overlay<T extends object>(defaults: T, base: object | null, args: Row, where: string): T {
  for (const key of Object.keys(args)) {
    if (!(key in defaults) && !READ_ONLY_FIELDS.has(key)) throw refuse(`${where} has no field "${key}".`);
  }
  const stored = (base ?? {}) as Row;
  const merged = Object.entries(defaults).map(([key, fallback]) => [
    key,
    (args[key] === undefined ? stored[key] : args[key]) ?? fallback,
  ]);
  return Object.fromEntries(merged) as T;
}

/** Every row of a list with its missing fields blanked, so callers may leave empty ones out. */
function fillRows<T extends object>(value: unknown, where: string, defaults: (index: number) => T): T[] {
  if (!Array.isArray(value)) throw refuse(`${where} must be a list.`);
  return value.map((row, index) => {
    const at = `${where}[${index}]`;
    if (!isRow(row)) throw refuse(`${at} must be an object.`);
    return overlay(defaults(index), null, row, at);
  });
}

type TagRef = CurrentAffairsInput["tags"][number];

const tagRows = (value: unknown, where: string) =>
  fillRows<TagRef>(value, where, () => ({ id: undefined, kind: "topic", name: "" }));

const sourceRows = (value: unknown, where: string) => fillRows(value, where, () => ({ name: "", url: "" }));

const correctionRows = (value: unknown) =>
  fillRows(value, "corrections", (index) => ({ key: `correction-${index}`, date: "", note: "" }));

function recordId(args: Row): number | undefined {
  const { id } = args;
  if (id === undefined || id === null) return undefined;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) throw refuse("id must be a positive whole number.");
  return id;
}

/** The status a save writes. Going live and coming down belong to the status tool, so no edit does either by accident. */
function savedStatus(requested: unknown, current: unknown, statusTool: string): "draft" | "scheduled" | "published" {
  if (requested === undefined || requested === null || requested === current) {
    return current === "scheduled" || current === "published" ? current : "draft";
  }
  if (requested !== "draft" && requested !== "scheduled") {
    throw refuse(`status can only be "draft" or "scheduled" here. Save first, then use ${statusTool} to publish or archive.`);
  }
  if (current === "published") {
    throw refuse(`this is live. Leave status out to edit it in place, or take it down with ${statusTool} first.`);
  }
  if (current === "archived" && requested === "scheduled") {
    throw refuse(`this is archived. Restore it with ${statusTool} before scheduling it.`);
  }
  return requested;
}

/** A live post keeps its exact publish time unless the call sets one: the stored value is cut to the minute. */
const savedPublishAt = (status: string, args: Row, merged: string) =>
  status === "published" && !args.publishAt ? "" : merged;

export function currentAffairsSaveBody(args: Row, existing: Row | null, adminId: number): CurrentAffairsInput {
  const id = recordId(args);
  if (!id && !args.contentType) throw refuse("contentType is required for a new post.");
  const { id: _id, status: requested, ...fields } = args;
  const status = savedStatus(requested, existing?.status, "current_affairs_status");
  const defaults: Omit<CurrentAffairsInput, "id" | "status"> = {
    contentType: "daily_digest",
    title: "",
    slug: "",
    summary: "",
    coverImageUrl: "",
    coverImageFileId: "",
    coverImageAlt: "",
    coverImageCredit: "",
    authorId: existing ? null : adminId,
    language: "en",
    publishAt: "",
    digestDate: "",
    atAGlance: [],
    body: "",
    readingTimeMinutes: 1,
    readingTimeIsManual: false,
    seoTitle: "",
    seoDescription: "",
    ogImageUrl: "",
    ogImageFileId: "",
    tags: [],
    sources: [],
    items: [],
    relatedIds: [],
    corrections: [],
    quiz: null,
  };
  const merged = overlay(defaults, existing, fields, "a current affairs post");
  return {
    ...merged,
    ...(id ? { id } : {}),
    status,
    publishAt: savedPublishAt(status, args, merged.publishAt),
    tags: tagRows(merged.tags, "tags"),
    sources: sourceRows(merged.sources, "sources"),
    items: fillRows<CurrentAffairsInput["items"][number]>(merged.items, "items", (index) => ({
      key: `item-${index}`,
      slug: undefined,
      headline: "",
      whyInNews: "",
      keyPoints: "",
      background: "",
      imageUrl: "",
      imageFileId: "",
      imageAlt: "",
      imageCredit: "",
      tags: [],
      sources: [],
    })).map((item, index) => ({
      ...item,
      tags: tagRows(item.tags, `items[${index}].tags`),
      sources: sourceRows(item.sources, `items[${index}].sources`),
    })),
    corrections: correctionRows(merged.corrections),
    quiz: quizBody(merged.quiz, args.quiz !== undefined),
  };
}

function quizBody(quiz: unknown, wasSent: boolean): CurrentAffairsInput["quiz"] {
  if (quiz === null) return null;
  if (!isRow(quiz)) throw refuse("quiz must be an object, or null to remove it.");
  const defaults: NonNullable<CurrentAffairsInput["quiz"]> = { title: "", questionCount: 1, isPublished: true, questions: [] };
  const merged = overlay(defaults, null, quiz, "quiz");
  const questions = fillRows<(typeof defaults.questions)[number]>(merged.questions, "quiz.questions", (index) => ({
    key: `question-${index}`,
    question: "",
    options: [],
    correctOption: null,
    explanation: "",
    tags: [],
  })).map((question, index) => ({ ...question, tags: tagRows(question.tags, `quiz.questions[${index}].tags`) }));
  // The editor lets a quiz be planned at a size it has not reached; a quiz sent here is sent whole.
  return { ...merged, questions, questionCount: wasSent ? Math.max(1, questions.length) : merged.questionCount };
}

export function examNewsSaveBody(args: Row, existing: Row | null, adminId: number): ExamNewsInput {
  const id = recordId(args);
  if (!id && !args.newsType) throw refuse("newsType is required for a new story.");
  const { id: _id, status: requested, ...fields } = args;
  const status = savedStatus(requested, existing?.status, "exam_news_status");
  const defaults: Omit<ExamNewsInput, "id" | "status"> = {
    title: "",
    slug: "",
    summary: "",
    newsType: "notification",
    examId: null,
    authorId: existing ? null : adminId,
    publishAt: "",
    body: "",
    heroImageUrl: "",
    heroImageFileId: "",
    heroImageAlt: "",
    heroImageCredit: "",
    keyDates: [],
    officialSourceName: "",
    officialSourceUrl: "",
    sources: [],
    corrections: [],
    seoTitle: "",
    seoDescription: "",
    ogTitle: "",
    ogDescription: "",
    ogImageUrl: "",
    ogImageFileId: "",
    canonicalUrl: "",
  };
  const merged = overlay(defaults, existing, fields, "an exam news story");
  return {
    ...merged,
    ...(id ? { id } : {}),
    status,
    publishAt: savedPublishAt(status, args, merged.publishAt),
    keyDates: fillRows(merged.keyDates, "keyDates", (index) => ({
      key: `date-${index}`,
      eventName: "",
      startDate: "",
      endDate: "",
      examDate: "",
      resultDate: "",
      note: "",
    })),
    sources: sourceRows(merged.sources, "sources"),
    corrections: correctionRows(merged.corrections),
  };
}

export function glossarySaveBody(args: Row, existing: Row | null): GlossaryInput {
  const id = recordId(args);
  const { id: _id, ...fields } = args;
  if (existing?.status === "published" && args.status === "draft") {
    throw refuse("this term is live. Leave status out to edit it in place, or take it down with glossary_unpublish.");
  }
  const defaults: Omit<GlossaryInput, "id"> = {
    term: "",
    slug: "",
    category: null,
    definition: "",
    explanationHeading: "",
    explanationFirst: "",
    explanationSecond: "",
    extraHeading: "",
    extraBody: "",
    productText: "",
    productUrl: "",
    productLabel: "",
    relatedTermIds: [],
    seoTitle: "",
    seoDescription: "",
    canonicalUrl: "",
    status: "draft",
  };
  return { ...overlay(defaults, existing, fields, "a glossary term"), ...(id ? { id } : {}) };
}

/**
 * A calendar record. The endpoint deletes every date missing from `events`, so here `events` only
 * edits (with an id) or adds (without one), and removing a date takes its id in removeEventIds.
 */
export function calendarExamSaveBody(args: Row, existing: Row | null): GecExamInput {
  const id = recordId(args);
  const { id: _id, events: changes, removeEventIds, ...fields } = args;
  if (!id && (!args.recordType || !args.category)) throw refuse("recordType and category are required for a new record.");
  const base = existing ? gecExamToInput(existing as unknown as GecExam) : emptyGecExam();
  const { events: storedEvents, id: _storedId, ...stored } = base;
  const { events: _events, id: _emptyId, ...defaults } = emptyGecExam();
  // On an existing record sortOrder is a stored field, not the read-only one an event carries.
  const merged = overlay(defaults, stored, fields, "a calendar record");

  if (removeEventIds !== undefined && !Array.isArray(removeEventIds)) throw refuse("removeEventIds must be a list of ids.");
  const removed = new Set<unknown>(removeEventIds ?? []);
  const known = new Set<unknown>(storedEvents.map((event) => event.id));
  for (const eventId of removed) {
    if (!known.has(eventId)) throw refuse(`this record has no date with id ${String(eventId)}.`);
  }
  const events: GecEventInput[] = storedEvents.filter((event) => !removed.has(event.id));

  if (changes !== undefined && !Array.isArray(changes)) throw refuse("events must be a list.");
  (changes ?? []).forEach((change: unknown, index: number) => {
    const at = `events[${index}]`;
    if (!isRow(change)) throw refuse(`${at} must be an object.`);
    const blank = { id: undefined, ...emptyGecEvent() };
    if (change.id === undefined || change.id === null) {
      if (!change.type || !change.dateStatus) throw refuse(`${at} is a new date and needs a type and a dateStatus.`);
      events.push(overlay<GecEventInput>(blank, null, change, at));
      return;
    }
    const position = events.findIndex((event) => event.id === change.id);
    if (position < 0) throw refuse(`${at}: this record has no date with id ${String(change.id)}.`);
    events[position] = overlay<GecEventInput>(blank, events[position], change, at);
  });

  return { ...merged, ...(id ? { id } : {}), events };
}

const withIds = (value: unknown, prefix: string): unknown =>
  Array.isArray(value) ? value.map((row) => (isRow(row) && !row.id ? { ...row, id: gecNewId(prefix) } : row)) : value;

/** One block of the calendar page's draft: objects are patched field by field, lists are replaced. */
export function calendarPageSaveBody(args: Row, page: GecPageContent): { block: string; page: GecPageContent } {
  const block = GEC_BLOCK_KEYS.find((key) => key === args.block);
  if (!block) throw refuse(`block must be one of ${GEC_BLOCK_KEYS.join(", ")}.`);
  if (!isRow(args.content)) throw refuse("content must be an object.");
  const parts = new Map<string, string>(
    (gecBlock(block)?.keys ?? []).map((path) => [path.startsWith("sections.") ? "section" : path, path])
  );
  if (parts.size === 0) throw refuse(`the ${block} block has nothing to edit.`);

  const next = structuredClone(page) as unknown as Row & { sections: Row };
  for (const [name, value] of Object.entries(args.content)) {
    const path = parts.get(name);
    if (!path) throw refuse(`the ${block} block has no part "${name}". It has: ${[...parts.keys()].join(", ")}.`);
    const holder = name === "section" ? next.sections : next;
    const key = name === "section" ? path.slice("sections.".length) : path;
    const current = holder[key];
    if (Array.isArray(current)) {
      if (!Array.isArray(value)) throw refuse(`${name} must be a list.`);
      holder[key] = withIds(value, key);
    } else {
      if (!isRow(value)) throw refuse(`${name} must be an object.`);
      const patched: Row = { ...(current as Row), ...value };
      holder[key] = "items" in patched ? { ...patched, items: withIds(patched.items, key) } : patched;
    }
  }
  return { block, page: next as unknown as GecPageContent };
}

/** Endpoint fields a call may leave out because the admin form always fills them. */
const WRITE_DEFAULTS: Record<string, Row> = {
  "admin/govt-exams-calendar/publish": { summary: "", addToPublicLog: false, publicText: "" },
  "admin/govt-exams-calendar/deadline-extend": { label: null },
  "admin/govt-exams-calendar/log-add": { section: "General", isPublic: false },
};

type ReadRecord = (path: string, query?: Record<string, number>) => Promise<unknown>;

/** The endpoint body for a write. Saves are laid over the stored record, which `read` fetches as the same admin. */
export async function buildWriteBody(routeKey: string, args: Row, adminId: number, read: ReadRecord): Promise<unknown> {
  const load = async (path: string, field: string): Promise<Row | null> => {
    const id = recordId(args);
    if (!id) return null;
    const payload = await read(path, { id });
    const record = isRow(payload) ? payload[field] : null;
    if (!isRow(record)) throw refuse(`no record with id ${id} on ${path}.`);
    return record;
  };

  switch (routeKey) {
    case "admin/current-affairs/save":
      return currentAffairsSaveBody(args, await load("admin/current-affairs/get", "post"), adminId);
    case "admin/exam-news/save":
      return examNewsSaveBody(args, await load("admin/exam-news/get", "post"), adminId);
    case "admin/glossary/save":
      return glossarySaveBody(args, await load("admin/glossary/get", "term"));
    case "admin/govt-exams-calendar/exam-save":
      return calendarExamSaveBody(args, await load("admin/govt-exams-calendar/exam", "exam"));
    case "admin/govt-exams-calendar/content-save": {
      const { page } = (await read("admin/govt-exams-calendar/content")) as { page: GecPageContent };
      return calendarPageSaveBody(args, page);
    }
    default:
      return { ...WRITE_DEFAULTS[routeKey], ...args };
  }
}
