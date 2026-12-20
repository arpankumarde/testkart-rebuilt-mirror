import type { AskAiSource } from "../endpoints/ask-ai/chat_POST.schema";

const help:AskAiSource={title:"Testkart Help Centre",href:"/help"};
const contact:AskAiSource={title:"Contact Testkart",href:"/contact"};
const teacherSupport:AskAiSource={title:"Teacher dashboard — Contact support",href:"/teacher/support"};
type Section={student:AskAiSource;studentGuide:string;teacher?:AskAiSource};
const sections:Record<string,Section>={
  courses:{student:{title:"Student dashboard — Courses",href:"/student/courses"},studentGuide:"Students can open Courses in the student dashboard, select an enrolled course, and see their progress. Courses can be filtered by in-progress or completed.",teacher:{title:"Teacher dashboard — Courses",href:"/teacher/courses"}},
  notes:{student:{title:"Student dashboard — Study Notes & PDFs",href:"/student/shop"},studentGuide:"Students can open Study Notes & PDFs in the student dashboard and select a purchased item to access its available files.",teacher:{title:"Teacher dashboard — Digital products",href:"/teacher/products"}},
  tests:{student:{title:"Student dashboard — Mock Tests",href:"/student/tests"},studentGuide:"Students can open Mock Tests in the student dashboard to access enrolled test series, track progress, and view performance.",teacher:{title:"Teacher dashboard — Test series",href:"/teacher/test-series"}},
  orders:{student:{title:"Student dashboard — Orders",href:"/student/orders"},studentGuide:"Students can open Orders in the student dashboard to view their order history, order details, and available invoices."},
};
export type NavigationAnswer={answer:string;sources:AskAiSource[]};
const teacherTerms=/\b(?:teachers?|educators?|instructors?|tutors?|coaching institutes?|sellers?)\b/i;
const studentTerms=/\b(?:students?|learners?|candidates?|buyers?)\b/i;
const creatorWorkflow=/\b(?:creat(?:e|ing|ion)|publish(?:ing|ed)?|unpublish|sell(?:ing)?|upload(?:ing)?|edit(?:ing)?|delet(?:e|ing)|manag(?:e|ing|ement)|build(?:ing)?|set (?:the |a |my )?price|add questions|pricing|commission|marketplace fees?|subscription|analytics|question bank)\b/i;
const learnerWorkflow=/\b(?:purchased|bought|enrolled|enrolment|enrollment|access|download|attend|take|attempt|resume|watch|study|start|view|open|read|where|find|see)\b/i;

// The audience is inferred from the words in the question, never the account role.
export function supportQuestionText(q:string):string {
  // A self-description isn't necessarily the subject of the request. Keep it
  // for first-person questions, but remove it when another audience is explicit.
  const prefix=q.match(/^(?:(?:i am|i['’]m|as)\s+(?:an?\s+)?(teacher|student|educator|learner|instructor|tutor)\b[\s,:-]*(?:(?:and\s+)?(?:i\s+)?(?:want|would like)\s+to\s+know\s+)?)/i);
  if(prefix){
    const rest=q.slice(prefix[0].length).trim();
    const describedAsTeacher=teacherTerms.test(prefix[1]);
    if((describedAsTeacher?studentTerms:teacherTerms).test(rest))return rest;
  }
  return q;
}
export function supportNavigation(question:string):NavigationAnswer|null {
  const q=supportQuestionText(question);
  const teacher=teacherTerms.test(q),student=studentTerms.test(q);
  if(/\b(?:contact|reach|speak to|talk to)\b.{0,40}\b(?:support|help team|customer care|relationship manager)\b|\b(?:support|customer care|help team)\b.{0,20}\b(?:contact|number|email)\b/i.test(q)||/^(?:testkart )?(?:support|help|contact support|customer care)[?.! ]*$/i.test(q)){
    return {answer:teacher&&!student?"Teachers can use Contact support in their teacher dashboard or the public Testkart contact page.":"Anyone can contact Testkart through the public contact page. Teachers can also use Contact support in their teacher dashboard.",sources:[contact,teacherSupport,help]};
  }
  // General login and account-creation questions may be covered by public guides.
  // Never return account records or infer who the person asking is.
  if(/\b(?:my account status|my password|forgot (?:my )?password|reset (?:my )?password|payment failed|order status|my refund|refund status|otp|private information)\b/i.test(q)){
    return {answer:"Ask AI cannot access account records, reset credentials or check an individual payment or order. Please use the appropriate Testkart support channel.",sources:[contact,teacherSupport,help]};
  }
  if(creatorWorkflow.test(q))return null; // Search public help for how-to questions, even if they say "my course".
  if(teacher&&student)return null; // Don't mistake an educator's student-management question for learner navigation.
  const section=/\b(?:notes?|pdfs?|ebooks?)\b/i.test(q)?sections.notes:
    /\bcourses?\b/i.test(q)?sections.courses:
    /\b(?:tests?|series)\b/i.test(q)?sections.tests:
    /\b(?:orders?|payments?|purchases?|receipts?|invoices?)\b/i.test(q)?sections.orders:null;
  if(section){
    const buyer=/\b(?:purchased|bought|enrolled|my orders?|my purchases?)\b/i.test(q);
    const personal=/\b(?:my|their|own)\b/i.test(q);
    const intent=learnerWorkflow.test(q)||personal;
    const dashboardAction=/\b(?:access|download|attend|take|attempt|resume|watch|start|view|open|read)\b/i.test(q);
    if(intent&&(buyer||(student&&(personal||dashboardAction)))&&!teacher){
      return {answer:section.studentGuide+" The link requires the appropriate student account; Ask AI cannot see personal purchases or records.",sources:[section.student,contact]};
    }
    if(intent&&teacher&&section.teacher&&(personal||/\b(?:open|access|view)\b/i.test(q))&&!/\b(?:by|from)\s+(?:the\s+)?(?:teacher|educator|instructor|tutor)\b/i.test(q)){
      const label=section.teacher.title.replace("Teacher dashboard — ","");
      return {answer:"Teachers can open "+label+" in the teacher dashboard. The link requires the appropriate teacher account; Ask AI cannot access private account records.",sources:[section.teacher,help]};
    }
    if(intent&&personal&&section.teacher){
      return {answer:"If you mean items you have purchased or enrolled in, use the student dashboard. If you mean items you create or manage as an educator, use the teacher dashboard. Both routes require the appropriate account.",sources:[section.student,section.teacher,help]};
    }
  }
  if(/\bdashboard\b/i.test(q)&&/\b(?:where|open|access|find|view|go to)\b/i.test(q)){
    const learners={title:"Student dashboard",href:"/student/dashboard"};
    const educators={title:"Teacher dashboard",href:"/teacher/dashboard"};
    return {answer:"Open the dashboard for the account you need. A dashboard requires the appropriate signed-in account.",sources:student&&!teacher?[learners]:teacher&&!student?[educators]:[learners,educators]};
  }
  if(student&&!teacher&&/\b(?:features?|what can|what do|how (?:does|do) testkart|getting started)\b/i.test(q)){
    return {answer:"The student dashboard provides access to courses, mock tests, study notes and PDFs, and orders. Students can also browse educational products in the Testkart marketplace.",sources:[sections.courses.student,sections.tests.student,sections.notes.student,sections.orders.student]};
  }
  if(/^(?:what is|what does|tell me about|about)\s+testkart[?.! ]*$/i.test(q)){
    return {answer:"Testkart is an educational platform where students can find courses, mock tests and study notes, and educators can create and publish their own educational products. You can ask about either audience.",sources:[{title:"Testkart marketplace",href:"/"},{title:"Getting started as a teacher",href:"/help/getting-started-teacher-guide-testkart"},help]};
  }
  return null;
}

export function isCatalogueDiscovery(q:string):boolean {
  return !creatorWorkflow.test(q)&&/\b(?:find|show|recommend|suggest|looking for|available|best|free|study material|compare)\b/i.test(q)&&/\b(?:tests?|series|courses?|notes?|pdfs?|bundles?|material|resources?|products?)\b/i.test(q);
}