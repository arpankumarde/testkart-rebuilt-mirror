import { safeHttpUrl } from "./safeHttpUrl";
import { serializeForInlineScript } from "./serializeForInlineScript";
import { getBrandedEmailHtml } from "./emailBaseTemplate";
import { renderStudentTemplateEmail } from "./studentTemplateEmails";

describe("safeHttpUrl", () => {
  it("keeps http and https links", () => {
    expect(safeHttpUrl("https://example.com/page?a=1")).toBe("https://example.com/page?a=1");
    expect(safeHttpUrl("http://example.com")).toBe("http://example.com/");
  });

  it("adds https to a scheme-less link", () => {
    expect(safeHttpUrl("example.com/me")).toBe("https://example.com/me");
    expect(safeHttpUrl("  www.example.in  ")).toBe("https://www.example.in/");
  });

  it("rejects script and data URLs, in any case and with hidden characters", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBe(null);
    expect(safeHttpUrl("JavaScript:alert(1)")).toBe(null);
    expect(safeHttpUrl(" \tjava\nscript:alert(1)")).toBe(null);
    expect(safeHttpUrl("\u0001javascript:alert(1)")).toBe(null);
    expect(safeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(null);
    expect(safeHttpUrl("vbscript:msgbox(1)")).toBe(null);
    expect(safeHttpUrl("mailto:a@b.com")).toBe(null);
  });

  it("rejects empty and non-string values", () => {
    expect(safeHttpUrl("")).toBe(null);
    expect(safeHttpUrl("   ")).toBe(null);
    expect(safeHttpUrl(null)).toBe(null);
    expect(safeHttpUrl(undefined)).toBe(null);
    expect(safeHttpUrl(42)).toBe(null);
  });

  it("leaves the probe account's website harmless", () => {
    // Stored as "https://javascript:alert(1)": an https URL whose port is not a number.
    const result = safeHttpUrl("https://javascript:alert(1)");
    expect(result === null || result.startsWith("https://")).toBe(true);
  });
});

describe("serializeForInlineScript", () => {
  it("cannot close the script element", () => {
    const out = serializeForInlineScript({ name: "</script><img src=x onerror=alert(1)>" });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(JSON.parse(out).name).toBe("</script><img src=x onerror=alert(1)>");
  });
});

describe("email escaping", () => {
  const payload = "Probe <img src=x onerror=alert(30019)> 30019";

  it("escapes tags in the title and preheader", () => {
    const html = getBrandedEmailHtml({ title: `Welcome, ${payload}`, heading: "Hi" });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(30019)&gt;");
  });

  it("does not double-escape a title a caller already escaped", () => {
    const html = getBrandedEmailHtml({ title: "Rahul &amp; Co", heading: "Hi" });
    expect(html).toContain("<title>Rahul &amp; Co</title>");
  });

  it("escapes placeholder values in student templates, keeping subject and text raw", () => {
    const rendered = renderStudentTemplateEmail("welcome_student", { displayName: payload });
    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).not.toContain("<img src=x");
    expect(rendered.html).toContain("Welcome, Probe &lt;img src=x onerror=alert(30019)&gt; 30019");
    expect(rendered.subject).toBe(`Welcome to Testkart, ${payload}`);
    expect(rendered.text).toContain(payload);
  });

  it("escapes a teacher's name in a student's review reminder", () => {
    const rendered = renderStudentTemplateEmail("review_reminder", {
      studentName: "Ananya",
      itemName: "SSC Mock 1",
      teacherName: payload,
      reviewLink: "https://testkart.in/student/tests",
    });
    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).not.toContain("<img src=x");
    expect(rendered.html).toContain("https://testkart.in/student/tests?utm_source=testkart");
  });

  it("keeps line breaks in a suspension reason and escapes the rest", () => {
    const rendered = renderStudentTemplateEmail("account_suspended", {
      displayName: "Ananya",
      actionPast: "suspended",
      actionTitle: "Account suspended",
      statusLine: "Your Testkart account is suspended.",
      reason: "Line one <b>\nLine two",
      reasonText: "Line one",
    });
    if (!rendered) throw new Error("expected a rendered email");
    expect(rendered.html).toContain("Line one &lt;b&gt;<br>Line two");
  });
});
