import { educatorProbePatterns, explicitEducator, isEducatorFollowup, rankEducators, topicWithoutEducator, type EducatorCandidate } from "./askAiEducatorQuery";
import { topicFrom } from "./askAiQuery";

const candidates:EducatorCandidate[]=[
  {kind:"teacher",id:"1",name:"EXAM MINT APPSC",slug:"pradeep-dasari"},
  {kind:"teacher",id:"2",name:"Sarkari Pathshala",slug:"sarkari-pathshala"},
  {kind:"teacher",id:"3",name:"SSC CGL Academy",slug:"ssc-cgl-academy"},
  {kind:"teacher",id:"4",name:"Dr. Mukesh Goyal",slug:"dr-mukesh-goyal"},
  {kind:"organization",id:"5",name:"Example Coaching Institute",slug:"example-coaching",orgType:"coaching"},
];

describe("Ask AI educator catalogue filters",()=>{
  it("separates an explicit seller name from exam and product terms",()=>{
    const explicit=explicitEducator("Find APPSC IPO mock tests by Exam Mint");
    expect(explicit?.name).toBe("exam mint");
    expect(topicFrom(explicit?.rest||"")).toBe("appsc ipo");
    const other=explicitEducator("Show study notes from Exam Mint for APPSC Group II");
    expect(other?.name).toBe("exam mint");
    expect(topicFrom(other?.rest||"")).toBe("appsc group 2");
  });
  it("finds a partial brand name without involving other educators",()=>{
    expect(rankEducators(candidates,"products by Exam Mint","exam mint",[]).map(m=>m.candidate.id)).toEqual(["1"]);
    expect(rankEducators(candidates,"Exam Mint mock tests",undefined,[]).map(m=>m.candidate.id)).toEqual(["1"]);
    expect(rankEducators(candidates,"Mukesh Goyal courses",undefined,[]).map(m=>m.candidate.id)).toEqual(["4"]);
  });
  it("accepts the public full name, a public slug, or a coaching institute",()=>{
    expect(rankEducators(candidates,"EXAM MINT APPSC",undefined,[])[0]?.candidate.id).toBe("1");
    expect(rankEducators(candidates,"by Pradeep Dasari","pradeep dasari",[])[0]?.candidate.id).toBe("1");
    expect(rankEducators(candidates,"Example Coaching Institute",undefined,[])[0]?.candidate.kind).toBe("organization");
  });
  it("doesn't widen explicit unknown educator searches or hijack exam queries",()=>{
    expect(rankEducators(candidates,"courses by Unknown Teacher","unknown teacher",[])).toEqual([]);
    expect(rankEducators(candidates,"SSC CGL mock tests",undefined,["SSC CGL"])).toEqual([]);
    expect(rankEducators(candidates,"Minted",undefined,[],"minted")).toEqual([]);
  });
  it("keeps the exam filter when the educator and exam share a word",()=>{
    expect(topicWithoutEducator("APPSC IPO mock tests Exam Mint","exam mint",["APPSC IPO"])).toBe("appsc ipo");
    expect(topicWithoutEducator("Exam Mint APPSC Group 2 mock tests","exam mint appsc",["APPSC Group 2"])).toBe("appsc group 2");
    expect(topicWithoutEducator("Exam Mint mock tests","exam mint")).toBe("");
  });
  it("preserves educator context for short follow-ups, not new standalone topics",()=>{
    expect(isEducatorFollowup("And free courses?","")).toBe(true);
    expect(isEducatorFollowup("What about CTET?","ctet")).toBe(true);
    expect(isEducatorFollowup("Find CTET tests","ctet")).toBe(false);
    expect(educatorProbePatterns("Find mock tests by Exam Mint","exam mint")).toEqual(["%exam%mint%"]);
  });
});