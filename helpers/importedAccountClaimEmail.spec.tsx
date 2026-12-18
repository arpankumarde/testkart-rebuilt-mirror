const base = {
  formerName: "OdishaMockTest",
  store: {
    name: "Odisha Job Alert",
    host: "www.odishajobalert.net",
    supportEmail: "help@example.com",
    fromAddress: "odishajobalert@mail.teachapp.in",
  },
  unsubscribeUrl: "https://testkart.in/email/unsubscribe?list=student_marketing&t=1.x",
};

describe("claim email for imported accounts", () => {
  let bounceStop: typeof import("./importedAccountClaimEmail").bounceStop;
  let buildClaimEmail: typeof import("./importedAccountClaimEmail").buildClaimEmail;
  beforeAll(async () => {
    // The store helpers read the admin session helpers, which need a secret at load.
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    ({ bounceStop, buildClaimEmail } = await import("./importedAccountClaimEmail"));
  });

  it("comes from the store and leads to its sign-in page", () => {
    const { html, text, subject } = buildClaimEmail({ ...base, displayName: "Riya Sharma" });
    expect(subject).toBe("OdishaMockTest is now Odisha Job Alert: claim your account");
    expect(html).toContain('href="https://www.odishajobalert.net/login"');
    expect(text).toContain("https://www.odishajobalert.net/login");
    expect(html).toContain("Hi Riya Sharma,");
    expect(html).toContain("mailto:help@example.com");
  });

  it("names Testkart nowhere but in the unsubscribe address, which still works", () => {
    const { html, text, subject } = buildClaimEmail({ ...base, displayName: "Riya" });
    expect(html).toContain(base.unsubscribeUrl);
    expect(text).toContain(base.unsubscribeUrl);
    for (const part of [html, text, subject]) {
      expect(part.split(base.unsubscribeUrl).join("")).not.toMatch(/testkart/i);
    }
  });

  it("escapes the name and leaves out a placeholder one", () => {
    expect(buildClaimEmail({ ...base, displayName: "<b>x</b>" }).html).toContain("Hi &lt;b&gt;x&lt;/b&gt;,");
    expect(buildClaimEmail({ ...base, displayName: "User_52" }).html).toContain("Hi,");
  });

  it("stops only when enough emails were sent and too many bounced", () => {
    expect(bounceStop(99, 50)).toBeNull();
    expect(bounceStop(1000, 40)).toBeNull();
    expect(bounceStop(1000, 41)).toContain("41 of 1000");
  });
});