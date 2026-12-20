import { isCatalogueDiscovery, supportNavigation, supportQuestionText } from "./askAiSupport";
import { isSupportQuestion } from "./askAiQuery";

describe("Ask AI role-independent support intent",()=>{
  it("provides student guidance based on the question",()=>{
    expect(supportNavigation("Where can students access purchased courses?")?.sources[0].href).toBe("/student/courses");
    expect(supportNavigation("How can I access my purchased notes?")?.sources[0].href).toBe("/student/shop");
    expect(supportNavigation("Where can students take mock tests?")?.sources[0].href).toBe("/student/tests");
  });
  it("routes teacher workflows to the shared published help search",()=>{
    for(const question of ["How do I publish my course?","How do teachers create a test series?","Can teachers sell notes?","What are Testkart's teacher plans?","How do teachers manage students who purchased a test series?"]){
      expect(supportNavigation(question)).toBeNull();
      expect(isCatalogueDiscovery(question)).toBeFalse();
      expect(isSupportQuestion(question)).toBeTrue();
    }
  });
  it("does not confuse the asker's self-description with the subject of the question",()=>{
    const studentQuestion="Where can students access purchased courses?";
    const teacherQuestion="How do teachers create a test series?";
    expect(supportNavigation("As a teacher, "+studentQuestion)).toEqual(supportNavigation(studentQuestion));
    expect(supportQuestionText("I am a student and I want to know "+teacherQuestion)).toBe(teacherQuestion);
    expect(supportQuestionText("As a student, how do I access my purchased notes?")).toBe("As a student, how do I access my purchased notes?");
  });
  it("links to teacher pages only when the question asks for them",()=>{
    expect(supportNavigation("Where can teachers open their courses?")?.sources[0].href).toBe("/teacher/courses");
  });
  it("offers both options when ownership is ambiguous",()=>{
    const result=supportNavigation("Where are my courses?");
    expect(result?.sources.map(s=>s.href)).toContain("/student/courses");
    expect(result?.sources.map(s=>s.href)).toContain("/teacher/courses");
  });
  it("preserves product discovery, including educator names",()=>{
    for(const q of ["Show products by Exam Mint","Find APPSC Group 2 mock tests","Find courses by teacher Exam Mint"]){
      expect(supportNavigation(q)).toBeNull();
      expect(isCatalogueDiscovery(q)).toBeTrue();
    }
  });
  it("does not reveal private information",()=>{
    const answer=supportNavigation("What is my order status?");
    expect(answer?.answer).toContain("cannot access account records");
    expect(answer?.sources.some(s=>s.href==="/contact")).toBeTrue();
  });
});