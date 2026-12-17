import { examNewsPublicMeta } from "./examNewsPublicMeta";

/** When students can apply, as YYYY-MM-DD; a side is null when the story does not give a firm date. */
export type ApplyWindow = { applyStart: string | null; applyEnd: string | null };

export type ApplyStatus = { tone: "open" | "urgent" | "upcoming" | "closed"; label: string };

type KeyDate = { eventName: string; startLabel: string | null; endLabel: string | null };

const URGENT_DAYS = 7;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const APPLYING = /appl|regist/i;
const NOT_APPLYING = /correct|edit|fee|scrutin|status/i;

/** "8 January 2027, 5:00 PM" to "2027-01-08". Null for tentative, partial or mistyped dates. */
const parseDay = (label: string | null): string | null => {
  if (!label || /tentative/i.test(label)) return null;
  const match = /^\s*(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})(?!\d)/i.exec(label);
  if (!match) return null;
  const month = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const date = new Date(Date.UTC(Number(match[3]), month, Number(match[1])));
  return date.getUTCMonth() === month ? date.toISOString().slice(0, 10) : null;
};

/**
 * The application window in a story's key dates: the earliest start and the latest end, so an
 * extension wins. An end date that cannot be read leaves the end unknown rather than an older one.
 */
const fromKeyDates = (keyDates: KeyDate[]): ApplyWindow => {
  const rows = keyDates.filter((row) => APPLYING.test(row.eventName) && !NOT_APPLYING.test(row.eventName));
  const starts = rows.map((row) => parseDay(row.startLabel)).filter((day): day is string => day !== null);
  const ends = rows.filter((row) => row.endLabel?.trim()).map((row) => parseDay(row.endLabel));
  return {
    applyStart: starts.sort()[0] ?? null,
    applyEnd: ends.includes(null) ? null : ends.sort().at(-1) ?? null,
  };
};

const formatDay = (day: string) => examNewsPublicMeta.formatDate(`${day}T12:00:00+05:30`);

/** `today` is the IST day as YYYY-MM-DD, or null in served HTML, which can be cached past midnight. */
const status = ({ applyStart, applyEnd }: ApplyWindow, today: string | null): ApplyStatus | null => {
  if (today && applyEnd && applyEnd < today) return { tone: "closed", label: "Applications closed" };
  if (today && applyStart && applyStart > today) return { tone: "upcoming", label: `Apply from ${formatDay(applyStart)}` };
  if (!applyEnd) return null;
  const daysLeft = today ? Math.round((Date.parse(applyEnd) - Date.parse(today)) / 86_400_000) : null;
  if (daysLeft === 0) return { tone: "urgent", label: "Last day to apply" };
  if (daysLeft !== null && daysLeft <= URGENT_DAYS) {
    return { tone: "urgent", label: `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left to apply` };
  }
  return { tone: "open", label: `Apply by ${formatDay(applyEnd)}` };
};

export const examNewsApplyWindow = { parseDay, fromKeyDates, status };