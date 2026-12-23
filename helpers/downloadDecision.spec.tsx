const base = { productId: 42, noteTitle: "Polity <Notes>", teacherName: "Asha Rao" };

describe("download decision emails", () => {
  let build: typeof import("./downloadDecision").buildDownloadDecisionEmails;
  let GROUP_TO: string;
  let MAX_BCC: number;
  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    ({ buildDownloadDecisionEmails: build, GROUP_TO, MAX_BCC } = await import("./downloadDecision"));
  });

  it("writes to a single student directly, by name", () => {
    const [mail, ...rest] = build({ ...base, decision: "approved", recipients: [{ email: "Riya@example.com", name: "Riya" }] });
    expect(rest.length).toBe(0);
    expect(mail.to).toBe("riya@example.com");
    expect(mail.bcc).toBeUndefined();
    expect(mail.subject).toBe("You can now download: Polity <Notes>");
    expect(mail.html).toContain("Hi Riya,");
    expect(mail.html).toContain("Polity &lt;Notes&gt;");
    expect(mail.html).not.toContain("<Notes>");
    expect(mail.html).toContain("https://testkart.in/student/shop/42");
  });

  it("puts several students in one BCC email that shows none of them", () => {
    const mails = build({
      ...base,
      decision: "declined",
      recipients: [
        { email: "riya@example.com", name: "Riya" },
        { email: "aman@example.com", name: "Aman" },
      ],
    });
    expect(mails.length).toBe(1);
    expect(mails[0].to).toBe(GROUP_TO);
    expect(mails[0].bcc).toEqual(["riya@example.com", "aman@example.com"]);
    expect(mails[0].subject).toContain("declined");
    for (const part of [mails[0].html, mails[0].text ?? ""]) expect(part).not.toMatch(/riya|aman|example\.com/i);
  });

  it("splits a group only when it passes the recipient limit", () => {
    const people = (n: number) => Array.from({ length: n }, (_, i) => ({ email: `s${i}@example.com`, name: null }));
    expect(build({ ...base, decision: "approved", recipients: people(MAX_BCC) }).length).toBe(1);
    const mails = build({ ...base, decision: "approved", recipients: people(MAX_BCC + 1) });
    expect(mails.map((m) => m.bcc?.length)).toEqual([MAX_BCC, 1]);
    expect(mails.every((m) => m.to === GROUP_TO)).toBeTrue();
  });

  it("skips missing, placeholder and repeated addresses", () => {
    const mails = build({
      ...base,
      decision: "approved",
      recipients: [
        { email: null, name: "A" },
        { email: " ", name: "B" },
        { email: "9876543210@mail.testkart.in", name: "C" },
        { email: "one@example.com", name: "User_52" },
        { email: "ONE@example.com", name: "D" },
      ],
    });
    expect(mails.length).toBe(1);
    expect(mails[0].to).toBe("one@example.com");
    expect(mails[0].text).toMatch(/^Hi,\n/);
    expect(build({ ...base, decision: "approved", recipients: [{ email: null, name: null }] })).toEqual([]);
  });
});
