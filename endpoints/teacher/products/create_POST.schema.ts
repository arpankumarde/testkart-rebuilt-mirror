import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { DigitalProducts } from "../../../helpers/schema";
import {
  NOTE_MAX_SECTIONS,
  NOTE_MAX_TEXTS,
  NOTE_TEXT_MAX_CHARS,
  type DigitalProductFileItem,
  type DigitalProductSectionItem,
  type DigitalProductTextItem,
} from "../../../helpers/digitalProductFileTypes";
import { MAX_ITEM_LANGUAGES, MAX_LANGUAGE_LENGTH } from "../../../helpers/itemLanguages";
import { visibilityInputSchema } from "../../../helpers/contentVisibility";
import { noEmoji } from "../../../helpers/emojiText";

const fileEntrySchema = z.object({
  title: noEmoji(z.string().min(1, "File title is required.").max(255, "File title must be 255 characters or fewer.")),
  fileUrl: z.string().url("Must be a valid URL."),
  fileId: z.string().optional().nullable(),
  fileSizeBytes: z.number().int().min(0).optional().nullable(),
  pageCount: z.number().int().min(0).optional().nullable(),
  /** Free preview for this file. Omitted keeps a saved file's setting; new files start with it off. */
  previewEnabled: z.boolean().optional(),
  /** Free preview pages, 1 up to the file's page count. Ignored while the preview is off. */
  previewPages: z.number().int().min(1, "Preview pages must be at least 1.").optional().nullable(),
  /** The key of the chapter (in `sections`) this file goes in. Only read when `sections` is sent. */
  sectionKey: z.string().max(64).optional().nullable(),
  /** Position shared with text notes. Defaults to the file's place in the list. */
  orderIndex: z.number().int().min(0).optional(),
});

export const fileEntrySchemaRef = fileEntrySchema;

/** A chapter. `key` is any id the client picks, unique in this request; files and texts point at it. */
export const sectionEntrySchema = z.object({
  id: z.number().int().positive().optional().nullable(),
  key: z.string().min(1).max(64),
  title: noEmoji(z.string().max(255, "Chapter names must be 255 characters or fewer.")),
});

/** A text note inside a chapter. Needs at least one PDF in the note. */
export const textEntrySchema = z.object({
  id: z.number().int().positive().optional().nullable(),
  sectionKey: z.string().min(1).max(64),
  title: noEmoji(z.string().max(255, "Text titles must be 255 characters or fewer.")),
  content: z.string().max(NOTE_TEXT_MAX_CHARS, "This text is too long. Split it into smaller texts."),
  isPreview: z.boolean().optional(),
  orderIndex: z.number().int().min(0),
});

export const schema = z.object({
  title: noEmoji(z
    .string()
    .min(3, "Title must be at least 3 characters long.")
    .max(255, "Title must be 255 characters or fewer.")),
  description: z.string().min(10, "Description must be at least 10 characters long."),
  shortDescription: z.string().max(255).optional().nullable(),
  price: z.number().min(0, "Price cannot be negative."),
  // Optional. Must sit between 0 and price; null or omitted means no discount.
  discountPrice: z.number().min(0, "Discounted price cannot be negative.").optional().nullable(),
  thumbnailUrl: z.string().url("Must be a valid URL.").optional().nullable(),
  thumbnailFileId: z.string().optional().nullable(),
  pdfUrl: z.string().url("Must be a valid URL.").optional(),
  pdfFileId: z.string().optional().nullable(),
  /** Legacy product-wide preview count, applied to every file when no file sends its own setting. */
  previewPages: z.number().int().min(0).optional().nullable(),
  pageCount: z.number().int().min(0).optional().nullable(),
  fileSizeBytes: z.number().int().min(0).optional().nullable(),
  /** Lets buyers download every PDF of the note. On unless the teacher turns it off. */
  allowDownload: z.boolean().optional(),
  language: z.string().optional().nullable(),
  /** Takes precedence over language; the legacy column stores the list's summary. */
  languages: z
    .array(z.string().trim().min(1).max(MAX_LANGUAGE_LENGTH))
    .max(MAX_ITEM_LANGUAGES, `Pick up to ${MAX_ITEM_LANGUAGES} languages.`)
    .optional(),
  category: z.string().optional().nullable(),
  tags: z.array(z.string()).optional().nullable(),
  examName: z.string().optional().nullable(),
  examNames: z
    .array(z.string().trim().min(1))
    .max(5)
    .optional()
    .describe("Official exam names, up to 5, first is the primary"),
  files: z.array(fileEntrySchema).optional().nullable(),
  /** Chapters in order. When sent, files and texts are saved into them and chapters left out are removed. */
  sections: z.array(sectionEntrySchema).max(NOTE_MAX_SECTIONS, `Use ${NOTE_MAX_SECTIONS} chapters or fewer.`).optional(),
  /** Text notes. Only read together with `sections`. */
  texts: z.array(textEntrySchema).max(NOTE_MAX_TEXTS, `Use ${NOTE_MAX_TEXTS} text notes or fewer.`).optional(),
  visibility: visibilityInputSchema,
});

export type InputType = z.infer<typeof schema>;

export type OutputType = Omit<Selectable<DigitalProducts>, "price" | "discountPrice" | "rating" | "fileSizeBytes"> & {
  price: number;
  discountPrice: number | null;
  rating: number | null;
  fileSizeBytes: number | null;
  files: DigitalProductFileItem[];
  sections: DigitalProductSectionItem[];
  texts: DigitalProductTextItem[];
};

export const postTeacherProductsCreate = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/teacher/products/create`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string; details?: string }>(
      await result.text()
    );
    throw new Error(errorObject.details || errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};