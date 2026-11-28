/*
 * Short forms of uuids for gateway order references. PayU takes transaction ids of limited length
 * (the longest seen paid is 34 characters), so a live order paid through PayU carries its uuid as
 * 22 base64url characters instead of 36 hex ones.
 */

export function compactUuid(uuid: string): string {
  return Buffer.from(uuid.replace(/-/g, ""), "hex").toString("base64url");
}

export function uuidFromCompact(compact: string): string | null {
  if (!/^[A-Za-z0-9_-]{22}$/.test(compact)) return null;
  const h = Buffer.from(compact, "base64url").toString("hex");
  if (h.length !== 32) return null;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Live class order references: 1:1 trials, live courses, package pay-now and package checkouts. */
export const isLiveOrderRef = (ref: string) => /^(mentorship-|lc-|lpn-|lpk-)/.test(ref);

/** PayU reference prefix for one live course's checkouts: lc-<22 chars>- (34 characters with the suffix). */
export const payuLiveCourseRefPrefix = (liveCourseId: string) => `lc-${compactUuid(liveCourseId)}-`;
