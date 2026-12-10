import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { slugify } from "../../../helpers/slugify";
import { schema, OutputType } from "./create_POST.schema";
import superjson from "superjson";
import { DEFAULT_CONTENT_VISIBILITY } from "../../../helpers/contentVisibility";
import { sanitizeOptionalHtml } from "../../../helpers/sanitizeHtml";
import { languagesSummary, normalizeLanguages } from "../../../helpers/itemLanguages";
import {
  applyLegacyPreviewPages,
  filePreviewError,
  isRealFileUrl,
  PLACEHOLDER_PDF_URL,
  ProductRuleError,
  toFileItem,
  type IncomingFile,
} from "../../../helpers/digitalProductRules";
import { noteContentsError, syncNoteContents, type IncomingKeyedFile, type NoteContents } from "../../../helpers/digitalProductContents";
import { assertStudyNoteFilesArePdfs } from "../../../helpers/studyNoteFileCheck";
import { productDiscountError } from "../../../helpers/digitalProductPricing";
import {
  ContentExamError,
  primaryExamFields,
  resolveExamSelection,
  saveContentExams,
} from "../../../helpers/contentExams";
import { minimumPriceError } from "../../../helpers/minimumPrice";
import { noteThumbnailRefusal } from "../../../helpers/teacherPlanAccess";

async function generateUniqueSlug(baseTitle: string): Promise<string> {
  // Leaves room for a -N suffix inside the 255-character slug column.
  const baseSlug = slugify(baseTitle).slice(0, 240).replace(/-+$/, "");
  
  const existingProduct = await db
    .selectFrom("digitalProducts")
    .select("id")
    .where("slug", "=", baseSlug)
    .executeTakeFirst();
  
  if (!existingProduct) {
    return baseSlug;
  }
  
  let counter = 1;
  while (true) {
    const candidateSlug = `${baseSlug}-${counter}`;
    const existing = await db
      .selectFrom("digitalProducts")
      .select("id")
      .where("slug", "=", candidateSlug)
      .executeTakeFirst();
    
    if (!existing) {
      return candidateSlug;
    }
    counter++;
  }
}

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, impersonatorAdminId } = await getServerUserSession(request);

    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const discountError =
      productDiscountError(input.price, input.discountPrice) ?? minimumPriceError("studyNote", input);
    if (discountError) {
      return new Response(superjson.stringify({ error: discountError }), { status: 400 });
    }

    if (input.thumbnailUrl) {
      const thumbnailRefusal = await noteThumbnailRefusal(effectiveTeacherId, user.role, impersonatorAdminId);
      if (thumbnailRefusal) {
        return new Response(superjson.stringify({ error: thumbnailRefusal }), { status: 403 });
      }
    }

    const exams = (await resolveExamSelection({ examNames: input.examNames, examName: input.examName })) ?? [];

    const slug = await generateUniqueSlug(input.title);

    // Only real uploads become file rows. A product created before its PDF
    // exists gets no row at all, so nothing can mistake it for a finished one.
    const realFiles = (input.files ?? []).filter((f) => isRealFileUrl(f.fileUrl));
    const incomingFiles: IncomingKeyedFile[] = realFiles.length > 0
      ? realFiles
      : input.pdfUrl && isRealFileUrl(input.pdfUrl)
        ? [{
            title: input.title,
            fileUrl: input.pdfUrl,
            fileId: input.pdfFileId ?? null,
            fileSizeBytes: input.fileSizeBytes ?? null,
            pageCount: input.pageCount ?? null,
          }]
        : [];
    const preparedFiles = applyLegacyPreviewPages(incomingFiles, input.previewPages) as IncomingKeyedFile[];
    const filesToInsert = preparedFiles.map((file) => ({
      title: file.title,
      fileUrl: file.fileUrl,
      fileId: file.fileId ?? null,
      fileSizeBytes: file.fileSizeBytes ?? null,
      pageCount: file.pageCount ?? null,
      previewEnabled: file.previewEnabled ?? false,
      previewPages: file.previewEnabled ? file.previewPages ?? null : null,
    }));
    for (const file of filesToInsert) {
      const error = filePreviewError(file.title, file.previewEnabled, file.previewPages, file.pageCount);
      if (error) throw new ProductRuleError(error);
    }
    if (input.sections !== undefined) {
      const problem = noteContentsError(input.sections, preparedFiles, input.texts ?? []);
      if (problem) throw new ProductRuleError(problem);
    }

    await assertStudyNoteFilesArePdfs(filesToInsert);

    const firstFile = filesToInsert[0];
    const totalBytes = filesToInsert.reduce((sum, f) => sum + (f.fileSizeBytes ?? 0), 0);
    const totalPages = filesToInsert.reduce((sum, f) => sum + (f.pageCount ?? 0), 0);
    // Older readers (the mobile app, admin review) still read one product-wide count.
    const productPreviewPages = filesToInsert.length > 0
      ? filesToInsert.reduce((max, f) => (f.previewEnabled ? Math.max(max, f.previewPages ?? 0) : max), 0)
      : input.previewPages ?? null;

    const { newProduct, contents } = await db.transaction().execute(async (trx) => {
      const product = await trx
        .insertInto("digitalProducts")
        .values({
          teacherId: effectiveTeacherId,
          title: input.title,
          slug: slug,
          description: sanitizeOptionalHtml(input.description),
          visibility: input.visibility ?? DEFAULT_CONTENT_VISIBILITY,
          shortDescription: input.shortDescription ?? null,
          price: input.price.toString(),
          discountPrice: input.discountPrice == null ? null : input.discountPrice.toString(),
          thumbnailUrl: input.thumbnailUrl ?? null,
          thumbnailFileId: input.thumbnailFileId ?? null,
          pdfUrl: firstFile?.fileUrl ?? PLACEHOLDER_PDF_URL,
          pdfFileId: firstFile?.fileId ?? null,
          previewPages: productPreviewPages,
          pageCount: totalPages || null,
          fileSizeBytes: firstFile ? totalBytes.toString() : null,
          allowDownload: input.allowDownload ?? true,
          ...(input.languages?.length
            ? { languages: normalizeLanguages(input.languages), language: languagesSummary(input.languages) }
            : { language: input.language ?? null }),
          category: input.category ?? null,
          tags: input.tags ?? null,
          ...primaryExamFields(exams),
          status: "draft",
          isPublished: false,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      if (exams.length > 0) await saveContentExams(trx, "digital_product", product.id, exams);

      if (input.sections !== undefined) {
        const saved = await syncNoteContents(trx, product.id, {
          sections: input.sections,
          files: preparedFiles.map((f) => ({ ...f, previewEnabled: f.previewEnabled ?? false })),
          texts: input.texts ?? [],
        });
        return { newProduct: product, contents: saved };
      }

      const rows = filesToInsert.length > 0
        ? await trx
            .insertInto("digitalProductFiles")
            .values(
              filesToInsert.map((file, orderIndex) => ({
                productId: product.id,
                title: file.title,
                fileUrl: file.fileUrl,
                fileId: file.fileId,
                fileSizeBytes: file.fileSizeBytes?.toString() ?? null,
                pageCount: file.pageCount,
                orderIndex,
                previewEnabled: file.previewEnabled,
                previewPages: file.previewPages,
              }))
            )
            .returningAll()
            .execute()
        : [];

      const legacy: NoteContents = { files: rows.map(toFileItem), sections: [], texts: [] };
      return { newProduct: product, contents: legacy };
    });

    const output: OutputType = {
      ...newProduct,
      price: Number(newProduct.price),
      discountPrice: newProduct.discountPrice === null ? null : Number(newProduct.discountPrice),
      rating: newProduct.rating ? Number(newProduct.rating) : null,
      fileSizeBytes: newProduct.fileSizeBytes ? Number(newProduct.fileSizeBytes) : null,
      ...contents,
    };

    return new Response(superjson.stringify(output), { status: 201 });
  } catch (error) {
    if (error instanceof ContentExamError || error instanceof ProductRuleError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 400 });
    }
    console.error("Error creating digital product:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({ error: "Failed to create product", details: errorMessage }),
      { status: 500 }
    );
  }
}