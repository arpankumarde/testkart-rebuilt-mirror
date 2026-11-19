import { renderTeacherOnboardingEmail, onboardingFirstName } from "./teacherOnboardingContent";
import { ONBOARDING_EMAIL_KEYS } from "./teacherOnboardingSchedule";

const ctx = {
  displayName: "HIMANSHI KHICHAWAT",
  published: false,
  unsubscribeUrl: "https://testkart.in/email/unsubscribe?list=teacher_onboarding&u=1&t=abc",
};

describe("teacherOnboardingContent", () => {
  it("signs every email from the founder, in HTML and in the text part", () => {
    for (const key of ONBOARDING_EMAIL_KEYS) {
      const email = renderTeacherOnboardingEmail(key, ctx);
      expect(email.html).toContain("Hamraj Kumar");
      expect(email.html).toContain("Founder &amp; CEO");
      expect(email.text).toContain("Hamraj Kumar\nFounder & CEO\nTestkart");
      // The sequence moved off the earlier sender on 28-11-2026.
      expect(email.html).not.toContain("Shivangi");
      expect(email.text).not.toContain("Shivangi");
    }
  });

  it("greets by first name and keeps the CRM UTMs", () => {
    const email = renderTeacherOnboardingEmail("e1", ctx);
    expect(email.html).toContain("Hi Himanshi,");
    expect(email.html).toContain("utm_source=testkart_crm");
    expect(email.html).toContain(ctx.unsubscribeUrl);
  });

  it("falls back to a plain greeting for an account that is not a person", () => {
    expect(onboardingFirstName("Pharma Scholars Academy")).toBe(null);
    const email = renderTeacherOnboardingEmail("e1", { ...ctx, displayName: "Pharma Scholars Academy" });
    expect(email.html).toContain("Hi there,");
  });
});
