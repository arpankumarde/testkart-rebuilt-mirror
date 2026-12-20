import { topicFrom, words } from "./askAiQuery";

export type EducatorCandidate = {kind:"teacher"|"organization";id:string;name:string;slug:string;orgType?:string|null};
export type EducatorMatch = {candidate:EducatorCandidate;nameQuery:string;full:boolean;length:number};
// Product words aren't removed from a name: brands such as "Exam Mint" and
// "Study Circle" legitimately contain them.
const nameWords=(s:string)=>words(s.replace(/['’]s\b/gi," "));
const generic=new Set("exam exams mock test tests series course courses study notes pdf pdfs teacher educators educator coaching academy institute classes online free paid group college school university centre center education learning preparation material materials resource resources product products show find by from for the on and of in is best available".split(" "));
const productWords=/\b(?:mock\s+tests?|test\s+series|tests?|courses?|study\s+notes?|notes?|pdfs?|bundles?|products?|resources?|materials?)\b/i;

/** Explicit seller syntax takes precedence over exam search. */
export function explicitEducator(q:string):{name:string;rest:string}|null {
  const marker=/\b(?:by|from)\s+(?:(?:teacher|educator|instructor|coaching institute)\s+)?/i.exec(q);
  const named=/\b(?:teacher|educator|instructor|coaching institute)\s+(?:named\s+)?/i.exec(q);
  const m=marker??(named&&productWords.test(q)?named:null);
  if(!m)return null;
  const before=q.slice(0,m.index);
  let after=q.slice(m.index+m[0].length).trim();
  // The rest of the exam/topic is often given after "for".
  const forMatch=/\s+for\s+/i.exec(after);
  let rest=before;
  if(forMatch){rest+=" "+after.slice(forMatch.index+forMatch[0].length);after=after.slice(0,forMatch.index);}
  after=after.replace(/\s+on\s+testkart\s*[?.!]*$/i,"").replace(/\s+please\s*[?.!]*$/i,"");
  // "from Exam Mint mock tests" is a useful alternate order. Preserve
  // potentially meaningful brand words except a trailing product-kind phrase.
  if(!productWords.test(before)){
    const trailing=/\s+(?:mock\s+tests?|test\s+series|courses?|study\s+notes?|notes?|pdfs?|bundles?|products?|resources?)\s*[?.!]*$/i.exec(after);
    if(trailing){rest+=" "+trailing[0];after=after.slice(0,trailing.index);}
  }
  const name=nameWords(after).slice(0,8).join(" ").slice(0,120).trim();
  if(name.length<2||/^\d+$/.test(name)||/^(?:testkart|here|the site|the app|online|any teacher|teachers|202\d)$/.test(name))return null;
  return {name,rest:rest.trim()};
}

/** Bounded probes, parameterized by the DB helper; not a model call. */
export function educatorProbePatterns(question:string, explicitName?:string, singleton?:string):string[] {
  const tokens=nameWords(explicitName??question).slice(0,18);
  const pattern=(parts:string[])=>"%"+parts.join("%")+"%";
  if(explicitName)return tokens.length?[pattern(tokens.slice(0,8))]:[];
  const pairs:string[]=[];
  for(let i=0;i<tokens.length-1;i++){
    const pair=tokens.slice(i,i+2);
    if(pair.every(w=>w.length>=2)&&pair.some(w=>!generic.has(w)))pairs.push(pattern(pair));
  }
  if(singleton&&nameWords(singleton).length===1&&singleton.length>=3&&!generic.has(singleton))pairs.push(pattern([singleton]));
  return [...new Set(pairs)].slice(0,19);
}

const same=(a:string[],b:string[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const contains=(a:string[],b:string[])=>b.length>0&&a.some((_,i)=>same(a.slice(i,i+b.length),b));
/** Prefer exact public display names/slugs; accept whole-word brand prefixes,
 * never arbitrary substrings ("mint" should not match "minutes"). */
export function rankEducators(candidates:EducatorCandidate[],question:string,explicitName:string|undefined,examNames:string[],singleton?:string):EducatorMatch[]{
  const q=nameWords(explicitName??question).slice(0,18);
  const examWords=new Set(examNames.flatMap(nameWords));
  const matches:EducatorMatch[]=[];
  for(const candidate of candidates){
    let best:EducatorMatch|undefined;
    for(const name of [candidate.name,candidate.slug]){
      const n=nameWords(name);
      if(!n.length)continue;
      if(explicitName){
        if(!contains(n,q))continue;
        const match={candidate,nameQuery:q.join(" "),full:same(n,q),length:q.length};
        if(!best||match.full&&!best.full)best=match;
        continue;
      }
      for(let size=Math.min(n.length,q.length);size>=1;size--){
        // Whole consecutive words, including a surname after an honorific.
        // Single words only match exact, otherwise ambiguous exam/provider
        // names could hijack normal product queries.
        for(let start=0;start+size<=n.length;start++){
          const part=n.slice(start,start+size);
          if(size===1&&!(singleton&&same(part,nameWords(singleton))&&n.length===1))continue;
          if(!contains(q,part)||part.every(w=>generic.has(w)||examWords.has(w)))continue;
          const nameQuery=part.join(" ");
          if(nameQuery.length>120)continue;
          const match={candidate,nameQuery,full:size===n.length,length:size};
          if(!best||size>best.length||size===best.length&&match.full&&!best.full)best=match;
        }
        if(best&&best.length>=size)break;
      }
    }
    if(best)matches.push(best);
  }
  if(!matches.length)return [];
  const longest=Math.max(...matches.map(m=>m.length));
  const top=matches.filter(m=>m.length===longest);
  const chosen=top.find(m=>m.full)??top[0];
  // Do not combine two different names simply because their match lengths tie.
  return top.filter(m=>m.nameQuery===chosen.nameQuery&&(!chosen.full||m.full));
}

export function topicWithoutEducator(question:string,name:string,examNames:string[]=[]):string {
  const q=nameWords(question),n=nameWords(name);
  const start=q.findIndex((_,i)=>same(q.slice(i,i+n.length),n));
  if(start<0)return topicFrom(question);
  const rest=topicFrom([...q.slice(0,start),...q.slice(start+n.length)].join(" "));
  const remaining=words(rest);
  // E.g. "Exam Mint APPSC Group 2" contains the official exam name APPSC
  // Group 2 even though APPSC is also part of the public educator name.
  for(const item of examNames){
    const exam=words(item);
    if(exam.length>1&&contains(q,exam)&&exam.some(w=>remaining.includes(w))&&exam.some(w=>!remaining.includes(w))){
      return topicFrom([...exam,...remaining.filter(w=>!exam.includes(w))].join(" "));
    }
  }
  return rest;
}
export function isEducatorFollowup(q:string,topic:string):boolean {
  return !topic||/^(?:and\b|also\b|what about\b|how about\b|more\b|show me more\b|same teacher\b|same educator\b|from the same\b|by the same\b)/i.test(q.trim());
}