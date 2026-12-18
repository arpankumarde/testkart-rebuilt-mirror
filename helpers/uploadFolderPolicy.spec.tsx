import { checkUploadTarget, isAdminOnlyUploadFolder, isAdminOnlyUploadKey } from "./uploadFolderPolicy";

const user = (folder: string, contentType: string, fileName: string) =>
  checkUploadTarget({ folder, contentType, fileName, isAdmin: false });
const admin = (folder: string, contentType: string, fileName: string) =>
  checkUploadTarget({ folder, contentType, fileName, isAdmin: true });

describe("checkUploadTarget", () => {
  it("accepts the app's own uploads", () => {
    expect(user("/avatars/students", "image/jpeg", "abc.jpg")).toEqual({
      ok: true,
      folder: "avatars/students",
      contentType: "image/jpeg",
      extension: "jpg",
    });
    expect(user("avatars/teacher", "image/png", "me.png").ok).toBe(true);
    expect(user("course/812", "video/mp4", "lesson.mp4").ok).toBe(true);
    expect(user("course/812", "application/pdf", "notes.pdf").ok).toBe(true);
    expect(user("course-intros", "video/quicktime", "intro.mov").ok).toBe(true);
    expect(user("library/30411", "video/webm", "a.webm").ok).toBe(true);
    expect(user("products/files", "application/pdf", "set.pdf").ok).toBe(true);
    expect(user("store", "application/pdf", "paper.pdf").ok).toBe(true);
    expect(user("store", "image/webp", "cover.webp").ok).toBe(true);
    expect(user("store", "video/mp4", "a.mp4").ok).toBe(false);
    expect(user("store/mockverse", "application/pdf", "paper.pdf").ok).toBe(false);
    expect(user("kyc/teachers", "image/webp", "pan.webp").ok).toBe(true);
    expect(admin("platform/current-affairs", "image/png", "x.png").ok).toBe(true);
    expect(admin("platform/blog-images/some-post", "image/jpeg", "x.jpeg").ok).toBe(true);
    expect(admin("spin-win", "image/gif", "x.gif").ok).toBe(true);
  });

  it("types untyped files from their extension and fixes missing extensions", () => {
    expect(user("bundle-videos", "application/octet-stream", "clip.mov")).toEqual({
      ok: true,
      folder: "bundle-videos",
      contentType: "video/quicktime",
      extension: "mov",
    });
    expect(user("products/files", "application/pdf", "notes")).toEqual({
      ok: true,
      folder: "products/files",
      contentType: "application/pdf",
      extension: "pdf",
    });
    expect(user("test-thumbnails", "image/png", "thumb.html")).toEqual({
      ok: true,
      folder: "test-thumbnails",
      contentType: "image/png",
      extension: "png",
    });
    expect(user("bundle-videos", "", "clip").ok).toBe(false);
  });

  it("refuses made-up and traversal folders", () => {
    for (const folder of [
      "probe28712",
      "randomfolder",
      "static",
      "../../public",
      "library/../admin",
      "library",
      "Library",
      "library/test",
      "avatars/30795",
      "course",
      "course/12/../../x",
      "kyc/teachers/30794",
      "platform/../x",
    ]) {
      expect(admin(folder, "image/png", "a.png").ok).withContext(folder).toBe(false);
    }
  });

  it("keeps admin folders to admins", () => {
    expect(user("platform/blog-images", "image/png", "a.png").ok).toBe(false);
    expect(user("spin-win", "image/png", "a.png").ok).toBe(false);
    expect(user("editor-images/blog", "image/png", "a.png").ok).toBe(false);
    expect(user("avatars/admin", "image/png", "a.png").ok).toBe(false);
    for (const folder of ["platform/exam-news", "platform/current-affairs", "platform/blog-images", "editor-images/blog", "editor-images/exam-news"]) {
      expect(isAdminOnlyUploadFolder(folder)).withContext(folder).toBe(true);
      expect(isAdminOnlyUploadKey(`${folder}/a.webp`)).toBe(true);
      expect(admin(folder, "image/webp", "a.webp").ok).toBe(true);
      expect(user(folder, "image/webp", "a.webp").ok).toBe(false);
    }
    expect(isAdminOnlyUploadFolder("course/812")).toBe(false);
    expect(isAdminOnlyUploadFolder("platform/../x")).toBe(false);
  });

  it("refuses page, script and vector types anywhere", () => {
    expect(user("avatars/teacher", "text/html", "a.html").ok).toBe(false);
    expect(user("avatars/teacher", "image/svg+xml", "a.svg").ok).toBe(false);
    expect(user("avatars/teacher", "application/octet-stream", "a.php").ok).toBe(false);
    expect(user("editor-images", "application/octet-stream", "a.svg").ok).toBe(false);
    expect(user("library/30411", "image/png", "a.png").ok).toBe(false);
    expect(user("products/files", "video/mp4", "a.mp4").ok).toBe(false);
  });
});
