import { renderConsoleTemplateEmail } from "./consoleTemplateEmails";
import { getBrandedEmailHtml } from "./emailBaseTemplate";
import { trackedEmailUrl } from "./emailTracking";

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

  it("keeps student links untagged and the app block in place", () => {
    const html = getBrandedEmailHtml({ ...options, audience: "student" });
    expect(html).toContain("tk-app-promo");
    expect(html).toContain("My dashboard");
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
