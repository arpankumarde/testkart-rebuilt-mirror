import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { slugify } from "../../../helpers/slugify";
import { schema, OutputType } from "./update_POST.schema";
import superjson from "superjson";
import { sanitizeOptionalHtml } from "../../../helpers/sanitizeHtml";
import { DigitalProductFileItem } from "../../../helpers/digitalProductFileTypes";
import { languagesSummary, normalizeLanguages } from "../../../helpers/itemLanguages";
import { sql } from "kysely";
import {
  applyLegacyPreviewPages,
  isRealFileUrl,
  listProductFiles,
  productPreviewPagesFromFiles,
  syncProductFiles,
  ProductRuleError,
} from "../../../helpers/digitalProductRules";
import { assertStudyNoteFilesArePdfs } from "../../../helpers/studyNoteFileCheck";
import { listProductSections, listProductTexts, syncNoteContents } from "../../../helpers/digitalProductContents";
import { productDiscountError } from "../../../helpers/digitalProductPricing";
import {
  ContentExamError,
  loadContentExamList,
  primaryExamFields,
  resolveExamSelection,
  saveContentExams,
} from "../../../helpers/contentExams";
import { priceChangeActor, setPriceChangeActor } from "../../../helpers/productPriceHistoryServer";
import { lacksRequiredPreview, minimumPriceError, PREVIEW_REQUIRED_MESSAGE } from "../../../helpers/minimumPrice";
import { noteThumbnailRefusal } from "../../../helpers/teacherPlanAccess";
import { emailDownloadDecision, settleDownloadRequests } from "../../../helpers/downloadDecision";

async function generateUniqueSlug(baseTitle: string, currentId: number): Promise<string> {
  // Leaves room for a -N suffix inside the 255-character slug column.
  const baseSlug = slugify(baseTitle).slice(0, 240).replace(/-+$/, "");
  
  const existingProduct = await db
    .selectFrom("digitalProducts")
    .select("id")
    .where("slug", "=", baseSlug)
    .where("id", "!=", currentId)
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
      .where("id", "!=", currentId)
      .executeTakeFirst();
    
    if (!existing) {
      return candidateSlug;
    }
    counter++;
  }
}

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole, impersonatorAdminId, session } = await getServerUserSession(request);

    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const existingProduct = await db
      .selectFrom("digitalProducts")
      .select(["id", "title", "slug", "isPublished", "price", "discountPrice", "thumbnailUrl", "allowDownload"])
      .where("id", "=", input.id)
      .where("teacherId", "=", effectiveTeacherId)
      .executeTakeFirst();

    if (!existingProduct) {
      return new Response(
        superjson.stringify({ error: "Product not found or unauthorized" }),
        { status: 404 }
      );
    }

    // A published product keeps its slug so its live URL does not break.
    let newSlug = existingProduct.slug;
    if (input.title && input.title !== existingProduct.title && !existingProduct.isPublished) {
      newSlug = await generateUniqueSlug(input.title, input.id);
    }

    const updateSet: Record<string, unknown> = {
      title: input.title,
      slug: newSlug,
      description: sanitizeOptionalHtml(input.description),
      shortDescription: input.shortDescription,
      price: input.price?.toString(),
      language: input.language,
      category: input.category,
      tags: input.tags,
      updatedAt: new Date(),
    };

    // Discounted price: an omitted value keeps the stored one, but it is
    // re-checked against the (possibly new) price. Making a note free
    // clears its discount.
    const nextPrice = input.price ?? Number(existingProduct.price);
    const priceError = minimumPriceError(
      "studyNote",
      {
        price: nextPrice,
        discountPrice: input.discountPrice !== undefined ? input.discountPrice : existingProduct.discountPrice,
      },
      existingProduct
    );
    if (priceError) {
      return new Response(superjson.stringify({ error: priceError }), { status: 400 });
    }
    if (nextPrice === 0 && input.discountPrice === undefined) {
      updateSet.discountPrice = null;
    } else {
      const nextDiscount =
        input.discountPrice !== undefined
          ? input.discountPrice
          : existingProduct.discountPrice === null
            ? null
            : Number(existingProduct.discountPrice);
      const discountError = productDiscountError(nextPrice, nextDiscount);
      if (discountError) {
        return new Response(superjson.stringify({ error: discountError }), { status: 400 });
      }
      if (input.discountPrice !== undefined) {
        updateSet.discountPrice = input.discountPrice === null ? null : input.discountPrice.toString();
      }
    }

    // An omitted thumbnail leaves the stored one alone (the form hides the uploader below
    // the Individual plan). Setting a new one needs that plan; removing one does not.
    if (input.thumbnailUrl && input.thumbnailUrl !== existingProduct.thumbnailUrl) {
      const thumbnailRefusal = await noteThumbnailRefusal(effectiveTeacherId, user.role, impersonatorAdminId);
      if (thumbnailRefusal) {
        return new Response(superjson.stringify({ error: thumbnailRefusal }), { status: 403 });
      }
    }
    if (input.thumbnailUrl !== undefined) updateSet.thumbnailUrl = input.thumbnailUrl;
    if (input.thumbnailFileId !== undefined) updateSet.thumbnailFileId = input.thumbnailFileId;
    if (input.allowDownload !== undefined) updateSet.allowDownload = input.allowDownload;
    if (input.languages !== undefined) {
      updateSet.languages = normalizeLanguages(input.languages);
      updateSet.language = languagesSummary(input.languages);
    }

    // Resolved before the transaction: the exam lookup uses the shared connection.
    const exams =
      input.examNames !== undefined || input.examName !== undefined
        ? await resolveExamSelection({
            examNames: input.examNames,
            examName: input.examName,
            existing: await loadContentExamList(db, "digital_product", input.id),
          })
        : undefined;
    if (exams) Object.assign(updateSet, primaryExamFields(exams));

    // A live note that has a preview cannot lose it. Notes that went live before
    // previews were required keep saving without one.
    const mustKeepPreview =
      existingProduct.isPublished &&
      !lacksRequiredPreview(await listProductFiles(db, input.id));

    // Only files new to this note are read; saved ones were checked when they were added.
    const incomingFiles = Array.isArray(input.files)
      ? input.files
      : input.pdfUrl !== undefined && isRealFileUrl(input.pdfUrl)
        ? [{ title: input.title ?? existingProduct.title, fileUrl: input.pdfUrl }]
        : [];
    if (incomingFiles.length > 0) {
      const savedRows = await db
        .selectFrom("digitalProductFiles")
        .select("fileUrl")
        .where("productId", "=", input.id)
        .execute();
      const savedUrls = new Set(savedRows.map((row) => row.fileUrl));
      await assertStudyNoteFilesArePdfs(incomingFiles.filter((f) => !savedUrls.has(f.fileUrl)));
    }

    const { updatedProduct, files, sections, texts, allowedStudentIds } = await db.transaction().execute(async (trx) => {
      await setPriceChangeActor(trx, priceChangeActor({ user, teacherRole, impersonatorAdminId, session }));
      let syncedFiles: DigitalProductFileItem[] | null = null;

      // Chapter-aware clients send the whole layout; older ones (the app, MCP) send files only
      // and leave chapters and texts as they are.
      if (Array.isArray(input.files) && input.sections !== undefined) {
        const contents = await syncNoteContents(trx, input.id, {
          sections: input.sections,
          files: applyLegacyPreviewPages(input.files, input.previewPages),
          texts: input.texts ?? [],
        });
        syncedFiles = contents.files;
      } else if (Array.isArray(input.files)) {
        syncedFiles = await syncProductFiles(trx, input.id, applyLegacyPreviewPages(input.files, input.previewPages));
      } else if (input.pdfUrl !== undefined && isRealFileUrl(input.pdfUrl)) {
        // Older clients send a single file as pdfUrl. A placeholder URL is
        // ignored so it can never overwrite a real file.
        const firstFileRow = await trx
          .selectFrom("digitalProductFiles")
          .select("id")
          .where("productId", "=", input.id)
          .orderBy("orderIndex", "asc")
          .limit(1)
          .executeTakeFirst();

        if (firstFileRow) {
          const updateFileSet: Record<string, unknown> = { fileUrl: input.pdfUrl };
          if (input.pdfFileId !== undefined) updateFileSet.fileId = input.pdfFileId;
          if (input.fileSizeBytes !== undefined) updateFileSet.fileSizeBytes = input.fileSizeBytes?.toString() ?? null;
          if (input.pageCount !== undefined) updateFileSet.pageCount = input.pageCount;
          if (input.title !== undefined) updateFileSet.title = input.title;
          await trx
            .updateTable("digitalProductFiles")
            .set(updateFileSet)
            .where("id", "=", firstFileRow.id)
            .execute();
        } else {
          await trx
            .insertInto("digitalProductFiles")
            .values({
              productId: input.id,
              title: input.title ?? existingProduct.title,
              fileUrl: input.pdfUrl,
              fileId: input.pdfFileId ?? null,
              fileSizeBytes: input.fileSizeBytes?.toString() ?? null,
              pageCount: input.pageCount ?? null,
              orderIndex: 0,
            })
            .execute();
        }
        syncedFiles = await listProductFiles(trx, input.id);
      }

      // A client without per-file previews sent one product-wide count and no file list.
      if (!Array.isArray(input.files) && input.previewPages !== undefined) {
        const pages = input.previewPages ?? 0;
        await trx
          .updateTable("digitalProductFiles")
          .set({
            previewEnabled: pages > 0,
            previewPages: pages > 0 ? sql<number>`least(${pages}, coalesce(nullif(page_count, 0), ${pages}))` : null,
          })
          .where("productId", "=", input.id)
          .execute();
        syncedFiles = await listProductFiles(trx, input.id);
      }

      const realFiles = (syncedFiles ?? []).filter((f) => isRealFileUrl(f.fileUrl));
      if (realFiles.length > 0) {
        updateSet.pdfUrl = realFiles[0].fileUrl;
        updateSet.pdfFileId = realFiles[0].fileId;
        updateSet.fileSizeBytes = realFiles.reduce((sum, f) => sum + (f.fileSizeBytes ?? 0), 0).toString();
        updateSet.pageCount = realFiles.reduce((sum, f) => sum + (f.pageCount ?? 0), 0) || null;
      }
      // Older readers (the mobile app, admin review) still read one product-wide count.
      const currentFiles = syncedFiles ?? (await listProductFiles(trx, input.id));
      if (mustKeepPreview && lacksRequiredPreview(currentFiles)) {
        throw new ProductRuleError(PREVIEW_REQUIRED_MESSAGE);
      }
      if (currentFiles.some((f) => isRealFileUrl(f.fileUrl))) {
        updateSet.previewPages = productPreviewPagesFromFiles(currentFiles);
      } else if (input.previewPages !== undefined) {
        updateSet.previewPages = input.previewPages;
      }

      const product = await trx
        .updateTable("digitalProducts")
        .set(updateSet)
        .where("id", "=", input.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      if (exams) await saveContentExams(trx, "digital_product", input.id, exams);

      // Turning downloads on in the editor answers the students who asked for them.
      const downloadsTurnedOn = input.allowDownload === true && !existingProduct.allowDownload;

      return {
        updatedProduct: product,
        files: syncedFiles ?? (await listProductFiles(trx, input.id)),
        sections: await listProductSections(trx, input.id),
        texts: await listProductTexts(trx, input.id),
        allowedStudentIds: downloadsTurnedOn ? await settleDownloadRequests(trx, input.id, "approved") : [],
      };
    });
    await emailDownloadDecision(input.id, "approved", allowedStudentIds);

    const output: OutputType = {
      ...updatedProduct,
      price: Number(updatedProduct.price),
      discountPrice: updatedProduct.discountPrice === null ? null : Number(updatedProduct.discountPrice),
      rating: updatedProduct.rating ? Number(updatedProduct.rating) : null,
      fileSizeBytes: updatedProduct.fileSizeBytes ? Number(updatedProduct.fileSizeBytes) : null,
      files,
      sections,
      texts,
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof ProductRuleError || error instanceof ContentExamError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 400 });
    }
    // The note was deleted while this save was running (an autosave racing a delete): nothing is left to update.
    if ((error as { code?: string }).code === "23503") {
      return new Response(superjson.stringify({ error: "This study note was deleted." }), { status: 404 });
    }
    console.error("Error updating digital product:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({ error: "Failed to update product", details: errorMessage }),
      { status: 500 }
    );
  }
}
