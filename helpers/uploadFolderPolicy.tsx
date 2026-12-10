/**
 * Which folders endpoints/upload/presign hands out keys in, and which file types each takes. The key becomes a
 * public cdn.testkart.in URL served with the uploaded Content-Type, so a free-form folder or type would let any
 * signed-in user host their own pages there (seen 18-12-2026: probe accounts stored HTML under made-up folders).
 * Folders are matched exactly or by prefix plus numeric id; anything else is refused.
 */

type FileKind = "image" | "video" | "pdf";

const TYPES: Record<FileKind, Record<string, string[]>> = {
  image: {
    "image/png": ["png"],
    "image/jpeg": ["jpg", "jpeg"],
    "image/jpg": ["jpg", "jpeg"],
    "image/webp": ["webp"],
    "image/gif": ["gif"],
  },
  video: {
    "video/mp4": ["mp4", "m4v"],
    "video/x-m4v": ["m4v"],
    "video/webm": ["webm"],
    "video/quicktime": ["mov"],
  },
  pdf: {
    "application/pdf": ["pdf"],
  },
};

type FolderRule = {
  /** Exact folder, or with idSuffix a prefix that must be followed by /<digits>. */
  folder: string;
  kinds: FileKind[];
  idSuffix?: "required" | "optional";
  adminOnly?: boolean;
};

const IMAGE: FileKind[] = ["image"];
const VIDEO: FileKind[] = ["video"];

const RULES: FolderRule[] = [
  { folder: "avatars/teacher", kinds: IMAGE },
  { folder: "avatars/students", kinds: IMAGE },
  { folder: "avatars/admin", kinds: IMAGE, adminOnly: true },
  { folder: "kyc/teachers", kinds: IMAGE },
  { folder: "kyc/students", kinds: IMAGE },
  { folder: "editor-images", kinds: IMAGE },
  { folder: "editor-images/blog", kinds: IMAGE, adminOnly: true },
  { folder: "editor-images/exam-news", kinds: IMAGE, adminOnly: true },
  { folder: "editor-videos", kinds: VIDEO },
  { folder: "test-thumbnails", kinds: IMAGE },
  { folder: "test-videos", kinds: VIDEO },
  { folder: "bundle-thumbnails", kinds: IMAGE },
  { folder: "bundle-videos", kinds: VIDEO },
  { folder: "thumbnails/live-tests", kinds: IMAGE },
  { folder: "live-test-videos", kinds: VIDEO },
  { folder: "products/thumbnails", kinds: IMAGE },
  { folder: "products/files", kinds: ["pdf"] },
  { folder: "course", kinds: ["image", "video", "pdf"], idSuffix: "required" },
  { folder: "library", kinds: ["video", "pdf"], idSuffix: "required" },
  { folder: "live-courses", kinds: IMAGE },
  { folder: "teacher-intro-videos", kinds: VIDEO },
  { folder: "teacher-posts", kinds: IMAGE },
  { folder: "organization-logos", kinds: IMAGE },
  { folder: "organization-covers", kinds: IMAGE },
  { folder: "organization-gallery", kinds: IMAGE },
  { folder: "organization-gallery-videos", kinds: VIDEO },
  { folder: "spin-win", kinds: IMAGE, adminOnly: true },
  { folder: "masterclass-cohosts", kinds: IMAGE, adminOnly: true },
];

/** Admin content folders: platform/<section> and platform/<section>/<slug> (help and blog articles). */
const PLATFORM_FOLDER = /^platform(\/[a-z0-9]+(-[a-z0-9]+)*){1,2}$/;

function findRule(folder: string, isAdmin: boolean): FolderRule | null {
  if (PLATFORM_FOLDER.test(folder)) {
    return isAdmin ? { folder, kinds: IMAGE, adminOnly: true } : null;
  }
  for (const rule of RULES) {
    if (rule.adminOnly && !isAdmin) continue;
    if (folder === rule.folder && rule.idSuffix !== "required") return rule;
    if (rule.idSuffix && new RegExp(`^${rule.folder}/[0-9]{1,12}$`).test(folder)) return rule;
  }
  return null;
}

export type UploadTargetCheck =
  | { ok: true; folder: string }
  | { ok: false; error: string };

/** Checks the folder, content type and file extension of an upload before a key is handed out. */
export function checkUploadTarget(input: {
  folder: string;
  contentType: string;
  fileName: string;
  isAdmin: boolean;
}): UploadTargetCheck {
  const folder = input.folder.trim().replace(/^\/+/, "").replace(/\/+$/, "");
  const rule = findRule(folder, input.isAdmin);
  if (!rule) return { ok: false, error: "Uploads to this folder are not allowed." };

  const contentType = input.contentType.trim().toLowerCase();
  const extension = input.fileName.trim().toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? null;
  const allowed = rule.kinds.some((kind) => {
    const extensions = TYPES[kind][contentType];
    return extensions !== undefined && extension !== null && extensions.includes(extension);
  });
  if (!allowed) {
    return { ok: false, error: `This file type cannot be uploaded here. Allowed: ${describeKinds(rule.kinds)}.` };
  }
  return { ok: true, folder };
}

function describeKinds(kinds: FileKind[]): string {
  const names: Record<FileKind, string> = {
    image: "JPG, PNG, WebP or GIF images",
    video: "MP4, WebM or MOV videos",
    pdf: "PDF files",
  };
  return kinds.map((kind) => names[kind]).join(", ");
}
