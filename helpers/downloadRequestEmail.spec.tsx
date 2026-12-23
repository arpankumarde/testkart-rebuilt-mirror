describe("download request emails", () => {
  let mod: typeof import("./downloadRequestEmail");
  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    mod = await import("./downloadRequestEmail");
  });

  it("tells the teacher that one answer covers everyone, with the message escaped", () => {
    const mail = mod.buildTeacherRequestEmail({
      to: "teacher@example.com",
      teacherName: "Asha Rao",
      studentName: "Riya",
      noteTitle: "Polity",
      message: "<b>please</b>",
    });
    expect(mail.to).toBe("teacher@example.com");
    expect(mail.html).toContain("one answer covers them all");
    expect(mail.text).toContain("one answer covers them all");
    expect(mail.html).toContain("&lt;b&gt;please&lt;/b&gt;");
  });

  it("confirms the request to the student and promises the answer", () => {
    const base = { to: "riya@example.com", teacherName: "Asha Rao", productId: 42, noteTitle: "Polity" };
    const mail = mod.buildStudentRequestEmail({ ...base, studentName: "Riya" });
    expect(mail.subject).toBe("Download request sent: Polity");
    expect(mail.text).toMatch(/^Hi Riya,\n/);
    expect(mail.text).toContain("is with Asha Rao");
    expect(mail.text).toContain("email you again when they allow or decline it");
    expect(mail.html).toContain("https://testkart.in/student/shop/42");
    expect(mod.buildStudentRequestEmail({ ...base, studentName: "User_52" }).text).toMatch(/^Hi,\n/);
  });
});