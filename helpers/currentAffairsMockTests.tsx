import type { InputType } from "../endpoints/current-affairs/list_GET.schema";
import type { PublicDigestCard } from "../endpoints/current-affairs/hub_GET.schema";
import { currentAffairsMeta } from "./currentAffairsMeta";

export const currentAffairsMockTestsPath = "/mock-test?category=current-affairs";
export const quizCatalogueFilters = (page = 1, onlyQuizzes = false, search = ""): InputType => ({
  type: "quiz", page, limit: onlyQuizzes ? 12 : 4, search: search.trim().slice(0, 200) || undefined,
});
export const quizReadPath = (card: PublicDigestCard) => currentAffairsMeta.canonicalPath(card);
export const quizAttemptPath = (card: PublicDigestCard) => `${quizReadPath(card)}#quiz`;
export const quizCardTitle = (card: PublicDigestCard) => card.contentType === "daily_digest" && card.digestDate
  ? `Daily Current Affairs Mock Test – ${currentAffairsMeta.formatDay(card.digestDate)}`
  : `${card.title} – Mock Test`;

/** The period a test covers ("31 December 2026"), or the post's own title when it has no date. */
export const quizCardPeriod = (card: PublicDigestCard) =>
  (card.digestDate && currentAffairsMeta.periodLabel(card.contentType, card.digestDate)) || card.title;

const weekdayFormatter = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" });

/** "Today", "Yesterday" or the weekday for a daily digest, else its type ("Weekly"). Pass null for today while server rendering. */
export const quizDayLabel = (card: PublicDigestCard, today: string | null) => {
  const day = card.digestDate ? Date.parse(`${card.digestDate}T00:00:00Z`) : NaN;
  if (card.contentType !== "daily_digest" || !Number.isFinite(day)) {
    return currentAffairsMeta.contentTypeShort(card.contentType);
  }
  const age = today ? (Date.parse(`${today}T00:00:00Z`) - day) / 86400000 : null;
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  return weekdayFormatter.format(day);
};

/** What a digest covers: its summary without the "Today's current affairs cover" every daily one opens with. */
export const quizTopics = (card: PublicDigestCard) => {
  const topics = (card.summary ?? "").trim().replace(/^today['’]s current affairs covers?:?\s+/i, "");
  return topics.charAt(0).toUpperCase() + topics.slice(1);
};