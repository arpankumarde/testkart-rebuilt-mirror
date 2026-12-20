export const ASK_AI_LIMIT = 12;
export const ASK_AI_GLOBAL_LIMIT = 300;
const ignored = new Set("a an the i me my we our you your please could can would should do does did is am are have has want need looking look find show list available suggest recommend best good top tell about what which where how to for in of on at from with and or testkart exam exams preparation preparing prepare material materials study mock mocks test tests series course courses notes note pdf pdfs bundle bundles product products free paid price pricing cost cheapest cheaper affordable only some any all more options option details there these those them ones one same also instead syllabus eligibility criteria qualification qualifications age limit marking scheme pattern cutoff cutoffs cut off overview vacancy vacancies dates date notification latest get getting buy purchase information resources resource give provide offered 2025 2026 2027".split(" "));
export function words(s: string): string[] { return s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []; }
export function topicFrom(question: string, previousTopic?: string): string {
  const q=question.replace(/\bgroup\s*[- ]?\s*iii\b/gi,"group 3").replace(/\bgroup\s*[- ]?\s*ii\b/gi,"group 2").replace(/\bgroup\s*[- ]?\s*i\b/gi,"group 1");
  const tokens=[...new Set(words(q).filter(w=>!ignored.has(w)&&(w.length>1||/^\d$/.test(w))))].slice(0,6);
  if (!tokens.length && previousTopic) return previousTopic.slice(0,120);
  return tokens.join(" ").slice(0,120);
}
export type CatalogueKind="test"|"course"|"product"|"bundle";
export function catalogueKinds(q:string):CatalogueKind[] {
  const kinds:CatalogueKind[]=[];
  if (/\b(?:mock tests?|tests?|test series)\b/i.test(q)) kinds.push("test");
  if (/\bcourses?\b/i.test(q)) kinds.push("course");
  if (/\b(?:notes?|pdfs?|ebooks?)\b/i.test(q)) kinds.push("product");
  if (/\bbundles?\b/i.test(q)) kinds.push("bundle");
  return kinds.length?kinds:["test","course","product","bundle"];
}
export function guideType(q:string):string|null {
  if (/\bsyllabus\b/i.test(q)) return "syllabus";
  if (/\b(?:eligibility|qualifications?|age limit)\b/i.test(q)) return "eligibility";
  if (/\b(?:exam pattern|marking scheme)\b/i.test(q)) return "exam_pattern";
  if (/\bcut[ -]?offs?\b/i.test(q)) return "cutoff";
  if (/\b(?:exam overview|exam details|exam information|about the exam)\b/i.test(q)) return "overview";
  return null;
}
export function isSupportQuestion(q:string):boolean {return /\b(?:how (?:do|can|to|should|does)|help|support|refund|login|log in|sign in|signup|sign up|account|password|payment|purchase|order|download|publish|upload|create|edit|delete|dashboard|subscription|pricing plans?|question bank|contact|not working|problem|issue|sell|selling|marketplace fees?|platform fees?|commission|teacher plans?|educator plans?|business plan|starter plan|analytics|enrollment|enrolment|manage|unpublish|features)\b/i.test(q)||(/\b(?:teachers?|students?|educators?|learners?)\b/i.test(q)&&/\b(?:what|how|can|where|does|do|fees?|plans?)\b/i.test(q));}
export function restrictedQuery(q:string):boolean {return /\b(?:gambl\w*|betting|casino|raffle|lottery|spin\s*(?:and|&)\s*win|spin\s*win|alcohol|vape|porn\w*|nicotine|cigarette\w*|sportsbook)\b/i.test(q);}
export function safePrompt(q:string):boolean {return !/[@]|\b\d{8,}\b|\b(?:otp|password|pin|card number|bank account|api key)\s*[:=]/i.test(q);}
export function scoreText(q:string,text:string) {
  const query=[...new Set(words(q).filter(w=>w.length>2&&!/^(how|the|can|you|for|and|with|what|where|are|does|testkart|could|would|please|about|want|need|from|this|that|have|help|your)$/.test(w)))];
  const terms=new Set(words(text));return query.reduce((score,w)=>score+(terms.has(w)||terms.has(w+"s")||(w.endsWith("s")&&terms.has(w.slice(0,-1)))?1:0),0);
}
export function plainText(html:string):string {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<\/?(?:p|div|li|h[1-6]|br|tr|blockquote|ol|ul)\b[^>]*>/gi,"\n").replace(/<[^>]*>/g," ").replace(/&(?:nbsp|amp|lt|gt|quot|apos|#39|#160);/g,x=>({"&nbsp;":" ","&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'","&#39;":"'","&#160;":" "}[x]||" ")).replace(/https?:\/\/\S+/g,"").replace(/[ \t]+/g," ").replace(/\n\s*\n/g,"\n").trim();
}