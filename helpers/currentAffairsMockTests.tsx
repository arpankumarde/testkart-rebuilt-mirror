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