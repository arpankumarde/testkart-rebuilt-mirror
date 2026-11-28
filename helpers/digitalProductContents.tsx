import type { Kysely } from "kysely";
import type { DB } from "./schema";
import { sanitizeHtml } from "./sanitizeHtml";
import { isRealFileUrl, ProductRuleError, syncProductFiles, type IncomingFile } from "./digitalProductRules";
import {
  NOTE_TEXT_MAX_CHARS,
  textHasContent,
  type DigitalProductFileItem,
  type DigitalProductSectionItem,
  type DigitalProductTextItem,
} from "./digitalProductFileTypes";

// Chapters and text notes of a study note. The client names each chapter with
// a key so new chapters, and the PDFs and texts placed in them, can be saved
// in one request before any of them has an id.
export type IncomingSection = { id?: number | null; key: string; title: string };

export type IncomingText = {
  id?: number | null;
  sectionKey: string;
  title: string;
  content: string;
  isPreview?: boolean;
  orderIndex: number;
};

export type IncomingKeyedFile = IncomingFile & { sectionKey?: string | null };

export type NoteContents = {
  files: DigitalProductFileItem[];
  sections: DigitalProductSectionItem[];
  texts: DigitalProductTextItem[];
};

export async function listProductSections(trx: Kysely<DB>, productId: number): Promise<DigitalProductSectionItem[]> {
  return trx
    .selectFrom("digitalProductSections")
    .select(["id", "title", "orderIndex"])
    .where("productId", "=", productId)
    .orderBy("orderIndex", "asc")
    .orderBy("id", "asc")
    .execute();
}

export async function listProductTexts(trx: Kysely<DB>, productId: number): Promise<DigitalProductTextItem[]> {
  return trx
    .selectFrom("digitalProductTexts")
    .select(["id", "sectionId", "title", "content", "orderIndex", "isPreview"])
    .where("productId", "=", productId)
    .orderBy("orderIndex", "asc")
    .orderBy("id", "asc")
    .execute();
}

const label = (title: string, fallback: string) => `"${title.trim() || fallback}"`;

const wordCount = (html: string) => {
  const plain = html.replace(/<[^>]*>?/gm, " ").replace(/&nbsp;/g, " ").trim();
  return plain ? plain.split(/\s+/).length : 0;
};

/** Chapters and text titles for the public notes page. Text content is never included. */
export async function loadNoteOutline(trx: Kysely<DB>, productId: number) {
  const [sections, texts] = await Promise.all([
    trx
      .selectFrom("digitalProductSections")
      .select(["id", "title"])
      .where("productId", "=", productId)
      .orderBy("orderIndex", "asc")
      .orderBy("id", "asc")
      .execute(),
    listProductTexts(trx, productId),
  ]);
  return {
    sections,
    texts: texts.map((t) => ({
      id: t.id,
      sectionId: t.sectionId,
      title: t.title,
      orderIndex: t.orderIndex,
      wordCount: wordCount(t.content),
      isPreview: t.isPreview,
    })),
  };
}

/** Problems with a save's chapters and texts that need no database, so the client can show them too. */
export function noteContentsError(
  sections: IncomingSection[],
  files: IncomingKeyedFile[],
  texts: IncomingText[]
): string | null {
  const keys = new Set<string>();
  for (const [i, section] of sections.entries()) {
    if (keys.has(section.key)) return "Two chapters share the same key. Reload the page and try again.";
    keys.add(section.key);
    if (!section.title.trim()) return `Chapter ${i + 1} needs a name.`;
  }
  for (const [i, text] of texts.entries()) {
    const name = label(text.title, `Text ${i + 1}`);
    if (!keys.has(text.sectionKey)) return `${name} is not in a chapter. Add it to one, or remove it.`;
    if (!text.title.trim()) return `Text ${i + 1} needs a title.`;
    if (!textHasContent(text.content)) return `${name} has no text yet. Write something or remove it.`;
    if (text.content.length > NOTE_TEXT_MAX_CHARS) return `${name} is too long. Split it into smaller texts.`;
  }
  const realFiles = files.filter((f) => isRealFileUrl(f.fileUrl));
  for (const [i, file] of realFiles.entries()) {
    if (file.sectionKey && !keys.has(file.sectionKey)) {
      return `${label(file.title, `File ${i + 1}`)} is not in a chapter. Add it to one, or remove it.`;
    }
  }
  if (texts.length > 0 && realFiles.length === 0) {
    return "Upload at least one PDF before adding text notes.";
  }
  return null;
}

// Saves chapters, PDFs and texts as one unit. Saved rows keep their ids
// (students and the app address files by id); rows left out are deleted.
export async function syncNoteContents(
  trx: Kysely<DB>,
  productId: number,
  input: { sections: IncomingSection[]; files: IncomingKeyedFile[]; texts: IncomingText[] }
): Promise<NoteContents> {
  const problem = noteContentsError(input.sections, input.files, input.texts);
  if (problem) throw new ProductRuleError(problem);

  const now = new Date();
  const savedSectionIds = new Set(
    (await trx.selectFrom("digitalProductSections").select("id").where("productId", "=", productId).execute()).map((r) => r.id)
  );
  const keyToId = new Map<string, number>();
  for (const [orderIndex, section] of input.sections.entries()) {
    const title = section.title.trim();
    if (section.id && savedSectionIds.has(section.id)) {
      await trx
        .updateTable("digitalProductSections")
        .set({ title, orderIndex, updatedAt: now })
        .where("id", "=", section.id)
        .where("productId", "=", productId)
        .execute();
      keyToId.set(section.key, section.id);
    } else {
      const row = await trx
        .insertInto("digitalProductSections")
        .values({ productId, title, orderIndex })
        .returning("id")
        .executeTakeFirstOrThrow();
      keyToId.set(section.key, row.id);
    }
  }

  const files = await syncProductFiles(
    trx,
    productId,
    input.files.map(({ sectionKey, ...file }) => ({
      ...file,
      sectionId: sectionKey ? keyToId.get(sectionKey) ?? null : null,
    }))
  );

  const savedTextIds = new Set(
    (await trx.selectFrom("digitalProductTexts").select("id").where("productId", "=", productId).execute()).map((r) => r.id)
  );
  const keptTextIds: number[] = [];
  for (const text of input.texts) {
    const values = {
      sectionId: keyToId.get(text.sectionKey) ?? null,
      title: text.title.trim(),
      content: sanitizeHtml(text.content),
      orderIndex: text.orderIndex,
      isPreview: !!text.isPreview,
    };
    if (text.id && savedTextIds.has(text.id)) {
      await trx
        .updateTable("digitalProductTexts")
        .set({ ...values, updatedAt: now })
        .where("id", "=", text.id)
        .where("productId", "=", productId)
        .execute();
      keptTextIds.push(text.id);
    } else {
      const row = await trx
        .insertInto("digitalProductTexts")
        .values({ productId, ...values })
        .returning("id")
        .executeTakeFirstOrThrow();
      keptTextIds.push(row.id);
    }
  }

  let staleTexts = trx.deleteFrom("digitalProductTexts").where("productId", "=", productId);
  if (keptTextIds.length > 0) staleTexts = staleTexts.where("id", "not in", keptTextIds);
  await staleTexts.execute();

  const keptSectionIds = Array.from(keyToId.values());
  let staleSections = trx.deleteFrom("digitalProductSections").where("productId", "=", productId);
  if (keptSectionIds.length > 0) staleSections = staleSections.where("id", "not in", keptSectionIds);
  await staleSections.execute();

  return {
    files,
    sections: await listProductSections(trx, productId),
    texts: await listProductTexts(trx, productId),
  };
}
