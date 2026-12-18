export const channels = ["Offline coaching centre","School or college","YouTube","Telegram / WhatsApp","Online teaching platforms","My own website or app","Private tuition","I haven't started teaching yet"] as const;
export const ranges = ["Just getting started","1–50","51–200","201–500","501–1,000","1,000+"] as const;
export const intents = ["Sell on the free marketplace","Launch my own branded website","Launch my own mobile app","Conduct online mock tests","Sell courses and study materials","Conduct live classes","Migrate from another platform","Just exploring","Purchase study materials as a student"] as const;
export const timelines = ["Immediately","Within 7 days","Within 30 days","Within 3 months","Just exploring"] as const;
export const tags = ["Marketplace","Website lead","App lead","Mock tests","Courses & notes","Live classes","Migration lead","Exploring","Student intent","High potential","Hot lead"] as const;
export function leadTags(values: readonly string[], size?: string, launch?: string) {
  const result: string[] = intents.flatMap((v,i) => values.includes(v) ? [tags[i]] : []);
  if (size === ranges[4] || size === ranges[5]) result.push(tags[9]);
  if (launch === timelines[0]) result.push(tags[10]);
  return result;
}
export function choose(values:string[], option:string, exclusive:readonly string[]) {
  if (values.includes(option)) return values.filter(v=>v!==option);
  return exclusive.includes(option) ? [option] : [...values.filter(v=>!exclusive.includes(v)), option];
}