// Fixed by payment timestamp so historical sales never enter a new rolling hold.
export const SALE_HOLD_START = "2026-12-29T00:00:00+05:30";
export const SALE_HOLD_HOURS = 24;

export function hasSaleHold(releaseAt: Date | string | null | undefined) {
  return releaseAt != null && new Date(releaseAt).getTime() >=
    Date.parse(SALE_HOLD_START) + SALE_HOLD_HOURS * 3600000;
}