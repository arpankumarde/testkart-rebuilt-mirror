import { emailTemplatesExtra } from "./emailTemplatesExtra";
import { orderConfirmation } from "./emailTemplates";
import { storeSender, withStoreLinks, type StoreEmailBrand } from "./storeEmailBrand";
import { renderStudentTemplateEmail } from "./studentTemplateEmails";

const STORE: StoreEmailBrand = {
  name: "Sharma & Sons <Academy>",
  host: "www.sharma-classes.com",
  supportEmail: "help@sharma-classes.com",
  fromAddress: "sharma@mail.teachapp.in",
};

const ORDER = {
  orderId: 42,
  totalAmount: 499,
  items: [{ title: "Mock Test 1", type: "test" as const, price: 499 }],
  date: new Date("2026-12-25T06:00:00Z"),
};

describe("student emails from a TeachApp store", () => {
  it("come from the store's address, with replies to its support email", () => {
    expect(storeSender(STORE)).toEqual({
      fromName: STORE.name,
      fromAddress: "sharma@mail.teachapp.in",
      replyTo: "help@sharma-classes.com",
    });
    expect(storeSender(null)).toEqual({});
  });

  it("lead to the store's own pages", () => {
    const base = "https://www.sharma-classes.com";
    expect(withStoreLinks("https://testkart.in/student/tests", STORE)).toBe(`${base}/learn/tests`);
    expect(withStoreLinks("https://testkart.in/student/shop", STORE)).toBe(`${base}/learn/notes`);
    expect(withStoreLinks("https://testkart.in/student/dashboard", STORE)).toBe(`${base}/learn`);
    expect(withStoreLinks("https://testkart.in/mock-test/live/7", STORE)).toBe(`${base}/learn/live`);
    expect(withStoreLinks("https://testkart.in/", STORE)).toBe(base);
    expect(withStoreLinks("https://testkart.in/student/tests", null)).toBe("https://testkart.in/student/tests");
  });

  it("lead to the store's own live class pages", () => {
    const base = "https://www.sharma-classes.com";
    const id = "3f1c2a9e-5b7d-4e2a-9c1f-8d6b4a2e7c10";
    expect(withStoreLinks("https://testkart.in/student/live-teaching", STORE)).toBe(`${base}/learn/classes`);
    expect(withStoreLinks(`https://testkart.in/student/mentorship/bookings/${id}`, STORE)).toBe(`${base}/learn/classes`);
    expect(withStoreLinks(`https://testkart.in/student/live-courses/${id}`, STORE)).toBe(`${base}/learn/live-courses/${id}`);
    expect(withStoreLinks("https://testkart.in/student/live-courses", STORE)).toBe(`${base}/learn/live-courses`);
    expect(withStoreLinks(`https://testkart.in/mentorship/classroom/booking/${id}`, STORE)).toBe(`${base}/learn/classroom/${id}`);
    expect(withStoreLinks(`https://testkart.in/mentorship/classroom/group/${id}`, STORE)).toBe(`${base}/learn/classroom/group/${id}`);
    expect(withStoreLinks("https://testkart.in/live-teaching/book/sharma", STORE)).toBe(`${base}/one-on-one`);
    expect(withStoreLinks("https://testkart.in/expert", STORE)).toBe(`${base}/one-on-one`);
    expect(withStoreLinks("https://testkart.in/expert/sharma", STORE)).toBe(base);
    expect(withStoreLinks("https://testkart.in/live-courses/ssc-maths", STORE)).toBe(`${base}/live-courses/ssc-maths`);
  });

  it("carry nothing of Testkart's", () => {
    const at = new Date("2026-12-26T06:00:00Z");
    const emails = [
      orderConfirmation(ORDER, STORE),
      emailTemplatesExtra.testCompleted("Asha", "Mock Test 1", 80, 80, 100, 40, 50, STORE),
      emailTemplatesExtra.freeTestEnrollment("Asha", "Mock Test 1", "Ravi", STORE),
      emailTemplatesExtra.freeCourseEnrollment("Asha", "Course", "Ravi", STORE),
      emailTemplatesExtra.liveTestEnrolled("Asha", "Live Test", at, STORE),
      emailTemplatesExtra.bundleEnrollmentStudent("Asha", "Bundle", "Ravi", ["Mock Test 1"], STORE),
      emailTemplatesExtra.digitalProductPurchase("Asha", "Notes", "Ravi", STORE),
      emailTemplatesExtra.mentorshipBookingConfirmed("Asha", "Ravi", "Trial 1:1 session (25 min)", at, 25, "3f1c2a9e-5b7d-4e2a-9c1f-8d6b4a2e7c10", STORE),
      emailTemplatesExtra.mentorshipBookingCancelled("Asha", "Ravi", "1:1 session (25 min)", at, "Unwell", true, STORE),
      emailTemplatesExtra.mentorshipBookingRescheduled("Asha", "Ravi", "1:1 session (25 min)", at, true, "3f1c2a9e-5b7d-4e2a-9c1f-8d6b4a2e7c10", STORE),
      renderStudentTemplateEmail("welcome_store_student", { storeName: STORE.name }, STORE)!,
      renderStudentTemplateEmail("live_test_reminder", { studentName: "Asha", testName: "Live", liveTestId: "7", timeUntilStart: "1 hour", startTime: "11:30" }, STORE)!,
      renderStudentTemplateEmail("live_test_results", { studentName: "Asha", testName: "Live", liveTestId: "7" }, STORE)!,
    ];
    for (const email of emails) {
      expect(`${email.subject} ${email.text} ${email.html}`.toLowerCase()).not.toContain("testkart");
      expect(email.html).toContain("help@sharma-classes.com");
      expect(email.html).toContain("https://www.sharma-classes.com/learn");
      expect(email.html).not.toContain("<Academy>");
    }
  });

  it("leaves Testkart's own emails as they were", () => {
    const email = orderConfirmation(ORDER);
    expect(email.subject).toBe("Your Testkart order #42 is confirmed");
    expect(email.html).toContain("https://testkart.in/student/dashboard?utm_source=testkart");
    expect(email.html).toContain("testkart.in</p>");
    expect(orderConfirmation(ORDER, null)).toEqual(email);
  });
});
