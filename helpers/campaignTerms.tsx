export type CampaignTermsBlock = { number: number | null; text: string };

/**
 * Splits the plain-text terms an admin typed into numbered points and loose lines. A first line
 * such as "Terms & Conditions - Winter Campaign" becomes the heading, without the part before the dash.
 */
export function parseCampaignTerms(terms: string): { heading: string | null; blocks: CampaignTermsBlock[] } {
  const lines = terms.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const title = lines[0]?.match(/^terms\s*(?:&|and)\s*conditions\b\s*[-\u2013\u2014:]*\s*(.*)$/i);
  const body = title ? lines.slice(1) : lines;
  return {
    heading: title?.[1] || null,
    blocks: body.map((line) => {
      const point = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
      return point ? { number: Number(point[1]), text: point[2] } : { number: null, text: line };
    }),
  };
}