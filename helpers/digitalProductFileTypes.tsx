export type DigitalProductFileItem = {
  id: number;
  title: string;
  fileUrl: string;
  fileId: string | null;
  fileSizeBytes: number | null;
  pageCount: number | null;
  /** Shared with text notes, so a chapter's PDFs and texts sort together. */
  orderIndex: number;
  /** Students can open this file's first previewPages pages for free. */
  previewEnabled: boolean;
  /** Free preview page count; null when the preview is off. */
  previewPages: number | null;
  /** The chapter it sits in; null for notes saved before chapters existed. */
  sectionId: number | null;
};

/** A chapter of a study note. It groups PDFs and text notes, like a course section. */
export type DigitalProductSectionItem = {
  id: number;
  title: string;
  orderIndex: number;
};

/** A text note written in the editor, read inside Testkart. Lives in a chapter beside its PDFs. */
export type DigitalProductTextItem = {
  id: number;
  sectionId: number | null;
  title: string;
  /** Sanitized HTML. */
  content: string;
  orderIndex: number;
  /** Anyone can read it from the notes page, before buying. */
  isPreview: boolean;
};

export const NOTE_TEXT_MAX_CHARS = 200_000;
export const NOTE_MAX_SECTIONS = 100;
export const NOTE_MAX_TEXTS = 500;

/** True when the HTML has visible text, not just empty tags or spaces. */
export const textHasContent = (html: string | null | undefined): boolean =>
  (html ?? "").replace(/<[^>]*>?/gm, "").replace(/&nbsp;/g, " ").trim().length > 0;
