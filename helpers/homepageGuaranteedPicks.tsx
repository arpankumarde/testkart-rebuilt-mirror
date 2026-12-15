export const SARKARI_PATHSHALA_TEACHER_ID = 27493;

/**
 * Exams whose paper has been sat: the homepage rails skip their products. Remove an exam here once
 * products for its next cycle are published. UP TGT: written exam 23-24 December 2026.
 */
export const HOMEPAGE_FINISHED_EXAMS = ["UP TGT"];

/**
 * Makes sure at least `minimum` of the first `visible` items come from `guaranteed` (the
 * lowest-ranked other items in that window give up their places), then mixes the two through
 * the window so the guaranteed ones do not sit together.
 */
export function homepageGuaranteedPicks<T extends { id: number }>(
  ranked: T[],
  guaranteed: T[],
  minimum: number,
  visible: number
): T[] {
  const guaranteedIds = new Set(guaranteed.map((item) => item.id));
  let window = ranked.slice(0, visible);
  const missing = minimum - window.filter((item) => guaranteedIds.has(item.id)).length;

  if (missing > 0) {
    const windowIds = new Set(window.map((item) => item.id));
    const added = guaranteed.filter((item) => !windowIds.has(item.id)).slice(0, missing);
    const others = window.filter((item) => !guaranteedIds.has(item.id));
    const dropped = new Set(others.slice(Math.max(others.length - added.length, 0)).map((item) => item.id));
    window = [...window.filter((item) => !dropped.has(item.id)), ...added];
  }

  const mixed = mix(
    window.filter((item) => !guaranteedIds.has(item.id)),
    window.filter((item) => guaranteedIds.has(item.id))
  );
  const placed = new Set(mixed.map((item) => item.id));
  const rest = ranked.filter((item) => !placed.has(item.id));

  return [...mixed, ...rest].slice(0, ranked.length);
}

/** Spreads both groups evenly across one list, each keeping its own order. */
function mix<T>(first: T[], second: T[]): T[] {
  return [first, second]
    .flatMap((group) => group.map((item, i) => ({ item, at: (i + 0.5) / group.length })))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}
