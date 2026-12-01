import { BookOpen, Compass, Newspaper, Users, type LucideIcon } from "lucide-react";
import { SEARCH_INTENTS, type SearchIntent } from "../endpoints/search/results_GET.schema";
import type { OutputType as SearchIntentsOutput } from "../endpoints/search/intents_GET.schema";

export { SEARCH_INTENTS, type SearchIntent };

/** `for` on /search: one of the intents, "all" for every category at once, or none yet (ask first). */
export type SearchView = SearchIntent | "all" | null;

export function parseSearchView(value: string | null): SearchView {
  if (value === "all") return "all";
  return (SEARCH_INTENTS as readonly string[]).includes(value ?? "") ? (value as SearchIntent) : null;
}

export function searchPath(query: string, view?: SearchView): string {
  const params = new URLSearchParams({ q: query.trim() });
  if (view) params.set("for", view);
  return `/search?${params.toString()}`;
}

export const examGuidePath = (examSlug: string) => `/exams/${examSlug}`;

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

export type SearchIntentOption = {
  intent: SearchIntent;
  Icon: LucideIcon;
  tone: "peach" | "lavender" | "blue";
  title: string;
  description: string;
  /** What it holds, e.g. "110 mock tests · 9 courses". */
  summary: string;
  total: number;
};

/** The intents worth offering for a query, in display order; empty ones are left out. */
export function searchIntentOptions(data: SearchIntentsOutput): SearchIntentOption[] {
  const { label, exams, counts } = data;
  const named = exams.length > 0;
  const quoted = `"${label}"`;

  const prepareParts = [
    counts.prepare.tests && count(counts.prepare.tests, "mock test", "mock tests"),
    counts.prepare.courses && count(counts.prepare.courses, "course", "courses"),
    counts.prepare.notes && count(counts.prepare.notes, "study note", "study notes"),
    counts.prepare.bundles && count(counts.prepare.bundles, "bundle", "bundles"),
  ].filter(Boolean);
  const tutorParts = [
    counts.tutor.teachers && count(counts.tutor.teachers, "teacher", "teachers"),
    counts.tutor.organizations && count(counts.tutor.organizations, "institute", "institutes"),
  ].filter(Boolean);

  const options: SearchIntentOption[] = [
    {
      intent: "prepare",
      Icon: BookOpen,
      tone: "peach",
      title: named ? `Prepare for ${label}` : `Study material for ${quoted}`,
      description: "Mock tests, courses, study notes and bundles",
      summary: prepareParts.join(" · "),
      total: counts.prepare.total,
    },
    {
      intent: "tutor",
      Icon: Users,
      tone: "lavender",
      title: named ? `Find ${label} teachers` : `Teachers for ${quoted}`,
      description: named ? "Teachers and coaching institutes who teach it" : "Teachers and institutes that match",
      summary: tutorParts.join(" · "),
      total: counts.tutor.total,
    },
    {
      intent: "news",
      Icon: Newspaper,
      tone: "blue",
      title: named ? `${label} news and updates` : `News about ${quoted}`,
      description: "Notifications, exam dates, admit cards and results",
      summary: count(counts.news.total, "story", "stories"),
      total: counts.news.total,
    },
  ];
  return options.filter((o) => o.total > 0);
}

export const EXAM_GUIDE_ICON = Compass;
export const EXAM_GUIDE_DESCRIPTION = "Syllabus, exam pattern, eligibility and cut-off";
