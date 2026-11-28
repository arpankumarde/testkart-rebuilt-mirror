import { renderConsoleTemplateEmail } from "./consoleTemplateEmails";
import { getBrandedEmailHtml } from "./emailBaseTemplate";
import { tagEmailLinks, trackedEmailUrl } from "./emailTracking";
import { renderStudentTemplateEmail } from "./studentTemplateEmails";

describe("trackedEmailUrl", () => {
  it("tags a Testkart link", () => {
    const url = trackedEmailUrl("https://testkart.in/teacher/earnings", "teacher_withdrawal_requested");
    expect(url).toContain("utm_source=testkart");
    expect(url).toContain("utm_medium=email");
    expect(url).toContain("utm_campaign=teacher_withdrawal_requested");
    expect(url).toContain("utm_content=cta");
  });

  it("keeps an existing query and hash", () => {
    const url = trackedEmailUrl("https://testkart.in/admin/reset-password?ref=mail#token=abc", "x");
    expect(url).toContain("ref=mail");
    expect(url).toContain("utm_campaign=x");
    expect(url.endsWith("#token=abc")).toBe(true);
  });

  it("leaves other links alone", () => {
    expect(trackedEmailUrl("https://play.google.com/store/apps", "x")).toBe(
      "https://play.google.com/store/apps"
    );
    expect(trackedEmailUrl("mailto:support@testkart.in", "x")).toBe("mailto:support@testkart.in");
    expect(trackedEmailUrl("https://testkart.in/x?utm_source=other", "x")).toBe(
      "https://testkart.in/x?utm_source=other"
    );
    // Braces would be percent-encoded, which breaks the substitution.
    expect(trackedEmailUrl("{{fixUrl}}", "x")).toBe("{{fixUrl}}");
    expect(trackedEmailUrl("https://testkart.in/_api/go?c=ABCDEFGH", "x")).toBe(
      "https://testkart.in/_api/go?c=ABCDEFGH"
    );
    expect(trackedEmailUrl("https://testkart.in/pay/tok123", "x")).toBe("https://testkart.in/pay/tok123");
  });
});

describe("renderStudentTemplateEmail", () => {
  it("tags a CTA whose URL was a placeholder, with the template key as campaign", () => {
    const rendered = renderStudentTemplateEmail("live_test_reminder", {
      studentName: "Ananya",
      testName: "SSC CGL Live 4",
      scheduledDate: "5 Dec 2026, 6:00 pm IST",
      liveTestId: "124",
    });
    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).toContain(
      "https://testkart.in/mock-test/live/124?utm_source=testkart&amp;utm_medium=email&amp;utm_campaign=student_live_test_reminder&amp;utm_content=cta"
    );
    expect(rendered.html).not.toContain("{{");
    expect(rendered.subject).toBe("Starting soon: SSC CGL Live 4");
  });

  it("does not double the student prefix", () => {
    const rendered = renderStudentTemplateEmail("student_bank_details_verified", { displayName: "Ananya" });
    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).toContain("utm_campaign=student_bank_details_verified&amp;");
  });
});

describe("tagEmailLinks", () => {
  it("tags our links once and leaves the rest byte-for-byte", () => {
    const html = `<a href="https://testkart.in/a?x=1&amp;y=2">A</a><a href="https://example.com/b">B</a>`;
    const once = tagEmailLinks(html, "c");
    expect(once).toContain(`href="https://testkart.in/a?x=1&amp;y=2&amp;utm_source=testkart&amp;utm_medium=email&amp;utm_campaign=c&amp;utm_content=link"`);
    expect(once).toContain(`href="https://example.com/b"`);
    expect(tagEmailLinks(once, "other")).toBe(once);
  });
});

describe("renderConsoleTemplateEmail", () => {
  it("returns null for a key with no code version", () => {
    expect(renderConsoleTemplateEmail("masterclass_confirmation", {})).toBe(null);
  });

  it("renders the teacher layout with a tagged CTA", () => {
    const rendered = renderConsoleTemplateEmail("content_review_rejected", {
      displayName: "Rahul Verma",
      contentType: "mock test",
      contentTitle: "Physics Mock Test 12",
      adminNotes: "Question 4 needs a clearer explanation.\nQuestion 9 has two correct options.",
      fixUrl: "https://testkart.in/teacher/create-test/8421/test-items",
    });

    if (!rendered) throw new Error("expected a rendered email");

    expect(rendered.subject).toBe('Your mock test "Physics Mock Test 12" needs changes');
    // The CTA carries the fixUrl, tagged with the template key as the campaign.
    expect(rendered.html).toContain(
      "https://testkart.in/teacher/create-test/8421/test-items?utm_source=testkart&amp;utm_medium=email&amp;utm_campaign=content_review_rejected&amp;utm_content=cta"
    );
    // Teacher audience: console link in the header, teacher note in the footer,
    // no student app block.
    expect(rendered.html).toContain("Teacher console");
    expect(rendered.html).toContain("you have a teacher account on Testkart");
    expect(rendered.html).not.toContain("tk-app-promo");
    // Reviewer notes keep their line breaks.
    expect(rendered.html).toContain("Question 4 needs a clearer explanation.<br>Question 9");
  });

  it("escapes values it is given", () => {
    const rendered = renderConsoleTemplateEmail("promo_code_used", {
      teacherName: "Rahul & Co <script>",
      studentName: "Ananya",
      promoCode: "WELCOME300",
      discountAmount: "300",
    });

    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).toContain("Rahul &amp; Co &lt;script&gt;");
    expect(rendered.html).not.toContain("<script>");
    // The text part keeps the raw value.
    expect(rendered.text).toContain("Hi Rahul & Co <script>");
  });

  it("gives an admin alert no teacher link", () => {
    const rendered = renderConsoleTemplateEmail("contact_form_admin_alert", {
      name: "Ananya Sharma",
      email: "ananya@example.com",
      message: "Tell me about the subscription plans.",
    });

    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).toContain("Automated notification from the Testkart platform");
    expect(rendered.html).not.toContain("Teacher console");
    expect(rendered.html).toContain("utm_campaign=contact_form_admin_alert");
  });

  it("leaves a placeholder the caller did not pass blank", () => {
    const rendered = renderConsoleTemplateEmail("bank_details_rejected", {
      displayName: "Rahul Verma",
    });

    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).not.toContain("{{reason}}");
  });
});

describe("getBrandedEmailHtml audiences", () => {
  const options = {
    title: "Subject",
    heading: "Heading",
    ctaLabel: "Go",
    ctaUrl: "https://testkart.in/student/dashboard",
  };

  it("tags student links with the default campaign and keeps the app block", () => {
    const html = getBrandedEmailHtml({
      ...options,
      audience: "student",
      bodyHtml: `<p><a href="https://testkart.in/account-suspension">Policy</a> <a href="https://testkart.in/email/unsubscribe?list=x&amp;t=1">Unsubscribe</a></p>`,
    });
    expect(html).toContain("tk-app-promo");
    expect(html).toContain("My dashboard");
    expect(html).toContain(
      "https://testkart.in/student/dashboard?utm_source=testkart&amp;utm_medium=email&amp;utm_campaign=student_email&amp;utm_content=cta"
    );
    expect(html).toContain("utm_campaign=student_email&amp;utm_content=header");
    expect(html).toContain("utm_campaign=student_email&amp;utm_content=logo");
    expect(html).toContain("account-suspension?utm_source=testkart&amp;utm_medium=email&amp;utm_campaign=student_email&amp;utm_content=link");
    expect(html).toContain(`href="https://testkart.in/email/unsubscribe?list=x&amp;t=1"`);
    expect(html).toContain(`href="https://play.google.com/store/apps/details?id=com.testkart.mocktest.courses.studynotes"`);
  });

  it("uses the campaign a student email names", () => {
    const html = getBrandedEmailHtml({ ...options, audience: "student", campaign: "student_order_confirmation" });
    expect(html).toContain("utm_campaign=student_order_confirmation&amp;utm_content=cta");
    expect(html).not.toContain("student_email");
  });

  it("leaves neutral mail without a campaign untagged", () => {
    const html = getBrandedEmailHtml({ ...options, ctaUrl: "https://testkart.in/reset-password?token=abc" });
    expect(html).not.toContain("utm_source");
  });

  it("defaults to the neutral audience", () => {
    const html = getBrandedEmailHtml(options);
    expect(html).not.toContain("tk-app-promo");
    expect(html).not.toContain("Teacher console");
    expect(html).toContain("support@testkart.in");
  });

  it("treats the deprecated studentAppPromo flag as the student audience", () => {
    const html = getBrandedEmailHtml({ ...options, studentAppPromo: true });
    expect(html).toContain("tk-app-promo");
  });
});
