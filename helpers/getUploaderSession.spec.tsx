import type { AdminProfile } from "./AdminTypes";
import type { User } from "./User";
import { isAdminOnlyUploadFolder } from "./uploadFolderPolicy";

describe("editorial upload session selection", () => {
  let uploader: typeof import("./getUploaderSession");
  let adminSession: typeof import("./getAdminSession");
  let userSession: typeof import("./getSetServerSession");
  beforeAll(async () => {
    process.env.JWT_SECRET = "upload-test-secret";
    process.env.DATABASE_URL = "postgres://test:test@localhost/test";
    uploader = await import("./getUploaderSession");
    adminSession = await import("./getAdminSession");
    userSession = await import("./getSetServerSession");
  });

  const request = new Request("https://testkart.in/_api/upload/presign");
  const admin = { id: 7, role: "admin" } as AdminProfile;
  const user = { id: 42, role: "teacher" } as User;

  it("uses the admin identity when both cookies exist for each editorial folder", async () => {
    const sessions = { user: jasmine.createSpy("user").and.resolveTo({ user, effectiveTeacherId: 42 }), admin: jasmine.createSpy("admin").and.resolveTo(admin) };
    for (const folder of ["platform/exam-news", "platform/current-affairs", "platform/blog-images", "editor-images/blog", "editor-images/exam-news"]) {
      expect(await uploader.getUploaderSession(request, isAdminOnlyUploadFolder(folder), sessions)).toEqual({ kind: "admin", admin });
    }
    expect(sessions.user).not.toHaveBeenCalled();
    expect(sessions.admin).toHaveBeenCalledTimes(5);
  });

  it("does not accept an ordinary login for an admin-only upload", async () => {
    const sessions = { user: jasmine.createSpy("user").and.resolveTo({ user, effectiveTeacherId: 42 }), admin: jasmine.createSpy("admin").and.rejectWith(new adminSession.NotAuthenticatedError()) };
    await expectAsync(uploader.getUploaderSession(request, true, sessions)).toBeRejectedWithError(userSession.NotAuthenticatedError);
    expect(sessions.user).not.toHaveBeenCalled();
  });

  it("preserves regular uploads and their ownership even with an admin login", async () => {
    const sessions = { user: jasmine.createSpy("user").and.resolveTo({ user, effectiveTeacherId: 41 }), admin: jasmine.createSpy("admin").and.resolveTo(admin) };
    expect(await uploader.getUploaderSession(request, false, sessions)).toEqual({ kind: "user", user, ownerUserId: 41 });
    expect(sessions.admin).not.toHaveBeenCalled();
  });
});