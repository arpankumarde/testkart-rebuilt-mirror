// Only approved educational categories are sent; the typed string never leaves this helper.
const EXAMS: readonly [string, RegExp][] = [
  ["NEET PG", /\bneet\s*pg\b/], ["NEET UG", /\bneet(?:\s*ug)?\b/],
  ["JEE Advanced", /\bjee\s*(?:advanced|advance|adv)\b/], ["JEE Main", /\b(?:iit\s*)?jee(?:\s*mains?)?\b/],
  ["UGC NET", /\b(?:ugc\s*net|nta\s*net|ugcnet)\b/], ["CSIR NET", /\b(?:csir\s*net|csir)\b/],
  ["SSC CGL", /\b(?:ssc\s*)?cgl\b/], ["SSC CHSL", /\b(?:ssc\s*)?chsl\b/],
  ["SSC MTS", /\b(?:ssc\s*)?mts\b/], ["SSC GD", /\bssc\s*gd\b/], ["SSC", /\bssc\b/],
  ["UPSC", /\b(?:upsc|ias|civil services)\b/], ["State PSC", /\b(?:uppsc|mppsc|bpsc|rpsc|appsc|tspsc|psc)\b/],
  ["Banking", /\b(?:ibps|sbi\s*(?:po|clerk)|banking|bank\s*po|rbi)\b/],
  ["Railways", /\b(?:rrb|railways?|ntpc|group\s*d)\b/], ["CTET", /\bctet\b/], ["State TET", /\b(?:uptet|reet|tet|htet|bihar\s*stet)\b/],
  ["CUET", /\bcuet\b/], ["CLAT", /\bclat\b/], ["GATE", /\bgate\b/], ["CAT", /\bcat\b/],
  ["Navodaya / JNVST", /\b(?:navodaya|jnvst|jnv)\b/], ["Sainik School", /\b(?:sainik|aissee)\b/], ["NDA / CDS", /\b(?:nda|cds)\b/],
  ...Array.from({length: 12}, (_, i): [string, RegExp] => [`Class ${12-i}`, new RegExp(`\\b(?:class|grade|standard)\\s*${12-i}\\b`)]),
  ["CBSE", /\bcbse\b/], ["ICSE / ISC", /\b(?:icse|isc)\b/],
  ["Board exams", /\b(?:board exams?|state board)\b/],
];
const SUBJECTS: readonly [string, RegExp][] = [
  ["Mathematics", /\b(?:maths?|mathematics|quantitative aptitude|quant)\b/],
  ["Physics", /\bphysics\b/], ["Chemistry", /\bchemistry\b/], ["Biology", /\b(?:biology|botany|zoology)\b/],
  ["Reasoning", /\b(?:reasoning|logical reasoning)\b/], ["English", /\benglish\b/], ["Hindi", /\bhindi\b/],
  ["General Knowledge", /\b(?:gk|general knowledge|general awareness|gs|general studies)\b/],
  ["Current affairs", /\bcurrent affairs\b/], ["Science", /\bscience\b/], ["Social science", /\b(?:social science|sst)\b/],
  ["History", /\bhistory\b/], ["Geography", /\bgeography\b/], ["Polity", /\b(?:polity|political science)\b/],
  ["Economics", /\b(?:economics|economy)\b/], ["Computer science", /\b(?:computer science|computer|informatics)\b/],
  ["Accountancy", /\b(?:accountancy|accounts)\b/], ["Teaching aptitude", /\b(?:teaching aptitude|paper\s*1)\b/],
];
const RESOURCES: readonly [string, RegExp][] = [
  ["Live tests", /\b(?:live tests?|live mock tests?)\b/],
  ["Live courses", /\b(?:live courses?|live classes?|live batches?)\b/],
  ["Bundles", /\b(?:bundles?|combos?)\b/],
  ["Exam guides", /\b(?:exam guides?|eligibility)\b/],
  ["Exam calendar", /\b(?:exam calendar)\b/],
  ["Glossary", /\b(?:glossary|definitions?)\b/],
  ["Articles", /\b(?:articles?|blog posts?)\b/],
  ["Help articles", /\b(?:help articles?|tutorials?)\b/],
  ["Previous papers", /\b(?:pyq|previous year|past papers?|previous papers?)\b/],
  ["Sample papers", /\b(?:sample papers?|model papers?|question papers?)\b/],
  ["Mock tests", /\b(?:mock tests?|test series|practice tests?|mock|quiz|mcqs?|questions?)\b/],
  ["Study notes", /\b(?:notes?|pdfs?|study material|handwritten|books?)\b/],
  ["Courses", /\b(?:courses?|batch|lectures?|classes?|coaching)\b/],
  ["Syllabus", /\b(?:syllabus|curriculum|exam pattern)\b/],
  ["Results / cut-off", /\b(?:results?|cut[ -]?off|merit list)\b/],
  ["Exam updates", /\b(?:admit card|notification|exam date|news|application form)\b/],
  ["Teachers", /\b(?:teachers?|tutors?|instructors?|educators?)\b/],
];
// Set membership also bounds arbitrary or malicious ingest requests.
const names = (pairs: readonly [string, RegExp][]) => new Set(pairs.map(([name]) => name));
const examNames = names(EXAMS), subjectNames = names(SUBJECTS), resourceNames = names(RESOURCES);
type SearchTopic = { exam: string; subject: string; resource: string };
const findName = (pairs: readonly [string, RegExp][], input: string) => pairs.find(([, re]) => re.test(input))?.[0] ?? "";
export function classifySearchDemand(input: string, fallbackResource?: string): SearchTopic | null {
  const q = input.trim().toLowerCase();
  if(q.length < 2 || q.length > 100 || /@|https?:|www\.|\d{5,}/i.test(q)) return null;
  const exam = findName(EXAMS, q);
  const subject = findName(SUBJECTS, q);
  const resource = findName(RESOURCES, q) || (fallbackResource && resourceNames.has(fallbackResource) ? fallbackResource : "");
  return { exam, subject, resource };
}
export function searchDemandLabel(t: SearchTopic): string | null {
  if ((t.exam && !examNames.has(t.exam)) || (t.subject && !subjectNames.has(t.subject)) || (t.resource && !resourceNames.has(t.resource))) return null;
  return [t.exam, t.subject, t.resource].filter(Boolean).join(" · ") || "Other searches";
}
