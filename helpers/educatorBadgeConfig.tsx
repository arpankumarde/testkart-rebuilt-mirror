export const levels = [
  {
    "name": "Rising",
    "min": 5,
    "color": "#16A34A"
  },
  {
    "name": "Popular",
    "min": 75,
    "color": "#2563EB"
  },
  {
    "name": "Star",
    "min": 500,
    "color": "#7C3AED"
  },
  {
    "name": "Elite",
    "min": 2500,
    "color": "#D97706"
  }
] as const;
export function badgeProgress(count:number,peak:number) {
 const best = Math.max(count,peak);
 return {current:[...levels].reverse().find(b=>best>=b.min),next:levels.find(b=>best<b.min)};
}
// Migration expression for the stored highest_badge column. Regenerate on threshold changes.
export const badgeExpression = "CASE "+[...levels].reverse().map(b=>"WHEN peak_count >= "+b.min+" THEN '"+b.name+"'").join(" ")+" END";