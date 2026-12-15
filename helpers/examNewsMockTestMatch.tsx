/**
 * The acronym that opens an exam name or a news headline, which in practice names the
 * conducting body: "BPSC TRE" gives BPSC. Null for state names and two-letter prefixes
 * ("UP", "Rajasthan"), which cover unrelated exams.
 */
export function conductingBody(name: string): string | null {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return /^[A-Z]{3,}$/.test(first) ? first : null;
}

/**
 * The CBSE exam a state board story's readers sit, when the story links to CBSE's own site:
 * schools in states such as Arunachal Pradesh are CBSE affiliated. Null for every other board.
 */
export function cbseExamName(examName: string, storyLinks: string): string | null {
  if (!/\bcbse\w*\.(gov|nic)\.in\b/i.test(storyLinks)) return null;
  const level = examName.match(/\bclass\s*(9|10|11|12)(?:th)?\b/i)?.[1];
  return level ? `CBSE Class ${level}` : null;
}

/* Words that say nothing about which exam a series is for. */
const GENERIC = new Set(["exam", "exams", "examination", "recruitment", "the", "of", "and"]);

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word && !GENERIC.has(word) && !/^20\d\d$/.test(word));

/** How many of the exam's own words the title carries, so "BPSC Prelims" outranks a school series filed under BPSC. */
export function titleRelevance(title: string, exam: string): number {
  const inTitle = new Set(wordsOf(title));
  return new Set(wordsOf(exam).filter((word) => inTitle.has(word))).size;
}