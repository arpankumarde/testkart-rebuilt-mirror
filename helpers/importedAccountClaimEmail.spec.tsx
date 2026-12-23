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
  let claimEmailRunSchema: typeof import("./importedAccountClaimEmail").claimEmailRunSchema;
  let nextWakeGap: typeof import("./importedAccountClaimEmail").nextWakeGap;
  beforeAll(async () => {
    // The store helpers read the admin session helpers, which need a secret at load.
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    ({ bounceStop, buildClaimEmail, claimEmailRunSchema, nextWakeGap } = await import("./importedAccountClaimEmail"));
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
    expect(bounceStop({ sent: 99, bounced: 50, bouncedAtOnce: 50 })).toBeNull();
    expect(bounceStop({ sent: 200, bounced: 11, bouncedAtOnce: 3 })).toBeNull();
    expect(bounceStop({ sent: 1000, bounced: 40, bouncedAtOnce: 40 })).toBeNull();
    expect(bounceStop({ sent: 1000, bounced: 41, bouncedAtOnce: 41 })).toContain("41 of 1000");
    expect(bounceStop({ sent: 1000, bounced: 81, bouncedAtOnce: 10 })).toContain("81 of 1000");
  });

  it("spreads a batch unevenly and finishes near the end time", () => {
    const hours = 5.5;
    for (let run = 0; run < 200; run++) {
      let left = hours * 3_600_000;
      const gaps: number[] = [];
      for (let remaining = 200; remaining > 0; remaining -= 1 + Math.floor(Math.random() * 3)) {
        const gap = nextWakeGap(remaining, left);
        gaps.push(gap);
        left -= gap;
      }
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(90_000);
      expect(Math.max(...gaps)).toBeLessThan(45 * 60_000);
      expect(new Set(gaps).size).toBeGreaterThan(gaps.length * 0.9);
      expect(left).toBeGreaterThan(-45 * 60_000);
      expect(left).toBeLessThan(90 * 60_000);
    }
  });

  it("refuses a batch too big for its hours", () => {
    expect(claimEmailRunSchema.safeParse({ limit: 200, hours: 5.5 }).success).toBeTrue();
    expect(claimEmailRunSchema.safeParse({ limit: 200, hours: 3 }).success).toBeFalse();
  });
});