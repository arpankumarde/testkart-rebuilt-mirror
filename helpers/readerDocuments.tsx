import superjson from "superjson";
import { db } from "./db";
import { activeAccessSql } from "./accessPlansServer";
import { getServerUserSession } from "./getServerUserSession";
import { PdfPreviewUnavailableError } from "./pdfPreviewRender";
import { isRealFileUrl } from "./digitalProductRules";
import type { ReaderDocumentRef } from "./readerDocumentRef";
import type { User } from "./User";
import { canDownloadCoursePdf } from "./coursePdfDownloadPolicy";

export class ReaderAccessError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export type ReaderDocument = {
  sourceUrl: string;
  title: string;
  // Pages past this are not part of the document for this viewer (a public preview's page count).
  lastPage: number | null;
  viewer: User | null;
  /** Full-file download is permitted only for an explicitly enabled enrolled lesson. */
  allowDownload?: boolean;
};

async function requireViewer(request: Request): Promise<User> {
  try {
    return (await getServerUserSession(request)).user;
  } catch (error) {
    if (error instanceof Error && error.name === "NotAuthenticatedError") {
      throw new ReaderAccessError(401, "Sign in to open this document.");
    }
    throw error;
  }
}

async function productFile(productId: number, fileId: number) {
  const file = await db
    .selectFrom("digitalProductFiles")
    .select(["fileUrl", "title"])
    .where("id", "=", fileId)
    .where("productId", "=", productId)
    .executeTakeFirst();
  if (!file) {
    throw new ReaderAccessError(404, "This file is not part of the study notes.");
  }
  return file;
}

export type NotePreview = { sourceUrl: string; title: string; lastPage: number };

// Each file carries its own free preview. A request without a file previews
// the first file that has one. Notes saved before files had rows keep the
// product-wide count on their single PDF.
export async function resolveNotePreview(productId: number, fileId?: number): Promise<NotePreview> {
  const product = await db
    .selectFrom("digitalProducts")
    .select(["pdfUrl", "title", "previewPages"])
    .where("id", "=", productId)
    .where("status", "=", "published")
    .executeTakeFirst();
  if (!product) {
    throw new ReaderAccessError(404, "Study notes not found.");
  }
  const files = (
    await db
      .selectFrom("digitalProductFiles")
      .select(["id", "title", "fileUrl", "pageCount", "previewEnabled", "previewPages"])
      .where("productId", "=", productId)
      .orderBy("orderIndex", "asc")
      .orderBy("id", "asc")
      .execute()
  ).filter((f) => isRealFileUrl(f.fileUrl));

  if (files.length === 0) {
    const pages = product.previewPages ?? 0;
    if (fileId) throw new ReaderAccessError(404, "This file is not part of the study notes.");
    if (pages < 1) throw new ReaderAccessError(404, "No preview pages are available for this document.");
    return { sourceUrl: product.pdfUrl, title: product.title, lastPage: pages };
  }

  const hasPreview = (f: (typeof files)[number]) => f.previewEnabled && (f.previewPages ?? 0) >= 1;
  const file = fileId ? files.find((f) => f.id === fileId) : files.find(hasPreview);
  if (!file) {
    throw new ReaderAccessError(
      404,
      fileId ? "This file is not part of the study notes." : "No preview pages are available for this document."
    );
  }
  if (!hasPreview(file)) {
    throw new ReaderAccessError(404, "This file has no free preview.");
  }
  const previewPages = file.previewPages as number;
  return {
    sourceUrl: file.fileUrl,
    title: file.title || product.title,
    lastPage: file.pageCount && file.pageCount > 0 ? Math.min(previewPages, file.pageCount) : previewPages,
  };
}

async function pdfLesson(courseId: number, lessonId: number) {
  const lesson = await db
    .selectFrom("courseLessons")
    .innerJoin("courseSections", "courseSections.id", "courseLessons.sectionId")
    .innerJoin("courses", "courses.id", "courseSections.courseId")
    .select([
      "courseSections.courseId",
      "courses.status as courseStatus",
      "courseLessons.contentUrl",
      "courseLessons.contentType",
      "courseLessons.isPreview",
      "courseLessons.allowDownload",
      "courseLessons.title",
    ])
    .where("courseLessons.id", "=", lessonId)
    .executeTakeFirst();
  if (!lesson || lesson.courseId !== courseId) {
    throw new ReaderAccessError(404, "Lesson not found.");
  }
  if (lesson.contentType !== "pdf" || !lesson.contentUrl) {
    throw new ReaderAccessError(404, "This lesson has no PDF.");
  }
  return { ...lesson, contentUrl: lesson.contentUrl };
}

// Checks that the caller may read the document and says where its file lives. The file location never
// leaves the server.
export async function resolveReaderDocument(request: Request, ref: ReaderDocumentRef): Promise<ReaderDocument> {
  switch (ref.type) {
    case "note": {
      const viewer = await requireViewer(request);
      const purchase = await db
        .selectFrom("digitalProductPurchases")
        .innerJoin("digitalProducts", "digitalProducts.id", "digitalProductPurchases.productId")
        .select(["digitalProducts.pdfUrl", "digitalProducts.title"])
        .where("digitalProductPurchases.productId", "=", ref.productId)
        .where("digitalProductPurchases.studentId", "=", viewer.id)
        .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
        .executeTakeFirst();
      if (!purchase) {
        throw new ReaderAccessError(403, "These study notes are not in your purchases, or your access has ended.");
      }
      const file = ref.fileId ? await productFile(ref.productId, ref.fileId) : null;
      return {
        sourceUrl: file?.fileUrl ?? purchase.pdfUrl,
        title: file?.title || purchase.title,
        lastPage: null,
        viewer,
      };
    }
    case "notePreview": {
      const preview = await resolveNotePreview(ref.productId, ref.fileId);
      return { ...preview, viewer: null };
    }
    case "lesson": {
      const viewer = await requireViewer(request);
      if (viewer.role !== "student" && viewer.role !== "admin") {
        throw new ReaderAccessError(403, "Only enrolled students can open this lesson.");
      }
      const lesson = await pdfLesson(ref.courseId, ref.lessonId);
      if (viewer.role === "student") {
        const enrollment = await db
          .selectFrom("courseEnrollments")
          .select("id")
          .where("courseId", "=", ref.courseId)
          .where("studentId", "=", viewer.id)
          .where(activeAccessSql("courseEnrollments.accessExpiresAt"))
          .executeTakeFirst();
        if (!enrollment) {
          throw new ReaderAccessError(403, "You are not enrolled in this course, or your access has ended.");
        }
      }
      return { sourceUrl: lesson.contentUrl, title: lesson.title, lastPage: null, viewer, allowDownload: canDownloadCoursePdf(lesson.allowDownload, viewer.role) };
    }
    case "lessonPreview": {
      const lesson = await pdfLesson(ref.courseId, ref.lessonId);
      if (lesson.courseStatus !== "published" || !lesson.isPreview) {
        throw new ReaderAccessError(404, "This lesson has no free preview.");
      }
      return { sourceUrl: lesson.contentUrl, title: lesson.title, lastPage: null, viewer: null };
    }
  }
}

export function readerErrorResponse(error: unknown, context: string): Response {
  if (error instanceof ReaderAccessError) {
    return new Response(superjson.stringify({ error: error.message }), { status: error.status });
  }
  if (error instanceof PdfPreviewUnavailableError) {
    return new Response(superjson.stringify({ error: "This document cannot be displayed." }), { status: 422 });
  }
  console.error(`${context}:`, error);
  return new Response(superjson.stringify({ error: "Failed to load the document." }), { status: 500 });
}