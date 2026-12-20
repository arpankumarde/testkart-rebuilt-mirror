import React, { useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  FileText,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Table as TableIcon,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { R2_PUBLIC_URL } from "../helpers/_publicConfigs";
import { optimizeEditorialImage } from "../helpers/optimizeEditorialImage";
import { STORE_FILE_FOLDER, STORE_POST_IMAGE_MAX_MB, STORE_POST_PDF_MAX_MB } from "../helpers/storePosts";
import { restorePastedText } from "../helpers/restorePastedText";
import { uploadFileToR2 } from "../helpers/useR2Upload";
import { Button } from "./Button";
import { Input } from "./Input";
import styles from "./StorePageEditor.module.css";

type Tool = {
  label: string;
  icon: LucideIcon;
  run: (editor: Editor) => void;
  active?: (editor: Editor) => boolean;
  articleOnly?: boolean;
};

const TOOLS: Tool[] = [
  { label: "Heading", icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { label: "Smaller heading", icon: Heading3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive("heading", { level: 3 }) },
  { label: "Bold", icon: Bold, run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { label: "Italic", icon: Italic, run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { label: "Underline", icon: Underline, run: (e) => e.chain().focus().toggleUnderline().run(), active: (e) => e.isActive("underline") },
  { label: "Bullet list", icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { label: "Numbered list", icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { label: "Quote", icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote"), articleOnly: true },
  {
    label: "Table",
    icon: TableIcon,
    // A table cannot go inside a table, so the button does nothing while the cursor is in one.
    run: (e) => !e.isActive("table") && e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    active: (e) => e.isActive("table"),
    articleOnly: true,
  },
  { label: "Undo", icon: Undo2, run: (e) => e.chain().focus().undo().run() },
  { label: "Redo", icon: Redo2, run: (e) => e.chain().focus().redo().run() },
];

const TABLE_ACTIONS: { label: string; run: (editor: Editor) => void }[] = [
  { label: "Add row", run: (e) => e.chain().focus().addRowAfter().run() },
  { label: "Add column", run: (e) => e.chain().focus().addColumnAfter().run() },
  // Tables pasted from Word and Excel come without one.
  { label: "Header row", run: (e) => e.chain().focus().toggleHeaderRow().run() },
  { label: "Delete row", run: (e) => e.chain().focus().deleteRow().run() },
  { label: "Delete column", run: (e) => e.chain().focus().deleteColumn().run() },
  { label: "Delete table", run: (e) => e.chain().focus().deleteTable().run() },
];

// The website shows only images uploaded here, so ones pasted from other sites are dropped at once.
const UploadedImage = Image.extend({
  parseHTML() {
    return [{ tag: `img[src^="https://${R2_PUBLIC_URL}/"]` }];
  },
});

/** What the teacher typed as a full web or email address, or null when it is not one. */
function linkAddress(text: string): string | null {
  const value = text.trim();
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(value)) return value;
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(value)) return `mailto:${value}`;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.includes(".") && !/\s/.test(value) ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Editor for the text teachers write on their website. It offers only what TeachApp keeps when it shows
 * the text (lib/rich-text.ts there): headings, lists, bold, italic and underline, and for blog posts and
 * events (`article`) also quotes, tables, links, uploaded images and links to uploaded PDFs. A legal page
 * would lose those.
 * `initialContent` is read once; give the editor a new key to load other text.
 */
export const StorePageEditor = ({
  initialContent,
  labelledBy,
  disabled,
  article = false,
  onChange,
  onUploadingChange,
}: {
  initialContent: string;
  labelledBy: string;
  disabled: boolean;
  article?: boolean;
  onChange: (html: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
}) => {
  // Older posts were saved with their tables as loose lines. They open as tables, and the next save keeps them.
  const [startContent] = useState(() => (article ? restorePastedText(initialContent) : initialContent));
  const [linkDraft, setLinkDraft] = useState<string | null>(null);
  const [uploading, setUploading] = useState<"image" | "pdf" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: article ? { openOnClick: false, defaultProtocol: "https", protocols: ["mailto"] } : false,
        strike: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      ...(article ? [UploadedImage, Table, TableRow, TableHeader, TableCell] : []),
    ],
    content: startContent,
    editorProps: {
      attributes: { class: styles.content, role: "textbox", "aria-multiline": "true", "aria-labelledby": labelledBy },
      // Text copied inside an editor is already in order.
      transformPastedHTML: (html) => (article && !html.includes("data-pm-slice") ? restorePastedText(html) : html),
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });
  const tools = TOOLS.filter((tool) => article || !tool.articleOnly);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      current
        ? {
            active: tools.map((tool) => tool.active?.(current) ?? false),
            link: article && current.isActive("link"),
            table: article && current.isActive("table"),
            imageAlt: article && current.isActive("image") ? String(current.getAttributes("image").alt ?? "") : null,
          }
        : null,
  });

  const applyLink = () => {
    if (!editor || linkDraft === null) return;
    const href = linkAddress(linkDraft);
    if (!href) {
      toast.error("Enter a full web address, such as https://example.com.");
      return;
    }
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: linkDraft.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    setLinkDraft(null);
  };

  const removeLink = () => {
    editor?.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkDraft(null);
  };

  // Changes the attribute in place: updateAttributes replaces the image, which would deselect it on every key.
  // TeachApp reads tags without angle brackets inside their attributes, so those are left out.
  const describeImage = (alt: string) =>
    editor?.commands.command(({ tr, state: current }) => {
      tr.setNodeAttribute(current.selection.from, "alt", alt.replace(/[<>]/g, ""));
      return true;
    });

  const addFile = async (event: React.ChangeEvent<HTMLInputElement>, kind: "image" | "pdf", insert: (file: File) => Promise<void>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor) return;
    setUploading(kind);
    onUploadingChange?.(true);
    try {
      await insert(file);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The file did not upload. Try again.");
    } finally {
      setUploading(null);
      onUploadingChange?.(false);
    }
  };

  const insertImage = async (file: File) => {
    const ready = await optimizeEditorialImage(file, STORE_POST_IMAGE_MAX_MB * 1024 * 1024);
    const { url } = await uploadFileToR2(ready, STORE_FILE_FOLDER, ready.name);
    if (editor && !editor.isDestroyed) editor.chain().focus().setImage({ src: url }).run();
  };

  // Selected text becomes the link; otherwise the file's name is added as one.
  const insertPdf = async (file: File) => {
    if (!/\.pdf$/i.test(file.name)) throw new Error("Choose a PDF file.");
    if (file.size > STORE_POST_PDF_MAX_MB * 1024 * 1024) throw new Error(`Choose a PDF of up to ${STORE_POST_PDF_MAX_MB} MB.`);
    const { url } = await uploadFileToR2(file, STORE_FILE_FOLDER, file.name);
    if (!editor || editor.isDestroyed) return;
    const { from, to } = editor.state.selection;
    const chain = editor.chain().focus();
    if (editor.state.doc.textBetween(from, to).trim()) chain.setLink({ href: url }).run();
    else chain.insertContentAt(to, { type: "text", text: file.name, marks: [{ type: "link", attrs: { href: url } }] }).run();
  };

  return (
    <div className={styles.frame}>
      <div className={styles.bar}>
        <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
          {tools.map((tool, index) => (
            <Button
              key={tool.label}
              type="button"
              size="icon-sm"
              variant={state?.active[index] ? "secondary" : "ghost"}
              aria-label={tool.label}
              title={tool.label}
              aria-pressed={tool.active ? Boolean(state?.active[index]) : undefined}
              disabled={!editor || disabled}
              onClick={() => editor && tool.run(editor)}
            >
              <tool.icon size={16} aria-hidden="true" />
            </Button>
          ))}
          {article && (
            <>
              <Button
                type="button"
                size="icon-sm"
                variant={state?.link ? "secondary" : "ghost"}
                aria-label="Link"
                title="Link"
                aria-expanded={linkDraft !== null}
                disabled={!editor || disabled}
                onClick={() => setLinkDraft(linkDraft === null ? String(editor?.getAttributes("link").href ?? "") : null)}
              >
                <Link2 size={16} aria-hidden="true" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!editor || disabled || uploading !== null}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus size={16} aria-hidden="true" /> {uploading === "image" ? "Uploading..." : "Image"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!editor || disabled || uploading !== null}
                onClick={() => pdfRef.current?.click()}
              >
                <FileText size={16} aria-hidden="true" /> {uploading === "pdf" ? "Uploading..." : "PDF"}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                hidden
                aria-label="Add an image"
                onChange={(event) => addFile(event, "image", insertImage)}
              />
              <input
                ref={pdfRef}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                aria-label="Add a PDF"
                onChange={(event) => addFile(event, "pdf", insertPdf)}
              />
            </>
          )}
        </div>
        {linkDraft !== null && !disabled && (
          <form
            className={styles.detail}
            onSubmit={(event) => {
              event.preventDefault();
              applyLink();
            }}
          >
            <Input
              autoFocus
              className={styles.detailInput}
              aria-label="Link address"
              placeholder="https://example.com"
              value={linkDraft}
              onChange={(event) => setLinkDraft(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setLinkDraft(null)}
            />
            <Button type="submit" size="sm">
              {state?.link ? "Update link" : "Add link"}
            </Button>
            {state?.link && (
              <Button type="button" size="sm" variant="ghost" onClick={removeLink}>
                Remove link
              </Button>
            )}
          </form>
        )}
        {state?.table && !disabled && (
          <div className={styles.detail} role="group" aria-label="Table">
            {TABLE_ACTIONS.map((action) => (
              <Button key={action.label} type="button" size="sm" variant="outline" onClick={() => editor && action.run(editor)}>
                {action.label}
              </Button>
            ))}
          </div>
        )}
        {state?.imageAlt != null && !disabled && (
          <div className={styles.detail}>
            <Input
              className={styles.detailInput}
              aria-label="Describe this image"
              placeholder="Describe this image for people who cannot see it"
              maxLength={200}
              value={state.imageAlt}
              onChange={(event) => describeImage(event.target.value)}
            />
            <Button type="button" size="sm" variant="ghost" onClick={() => editor?.chain().focus().deleteSelection().run()}>
              Remove image
            </Button>
          </div>
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
};