import React from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Heading3, Italic, List, ListOrdered, Redo2, Underline, Undo2, type LucideIcon } from "lucide-react";
import { Button } from "./Button";
import styles from "./StorePageEditor.module.css";

type Tool = { label: string; icon: LucideIcon; run: (editor: Editor) => void; active?: (editor: Editor) => boolean };

const TOOLS: Tool[] = [
  { label: "Heading", icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { label: "Smaller heading", icon: Heading3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive("heading", { level: 3 }) },
  { label: "Bold", icon: Bold, run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { label: "Italic", icon: Italic, run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { label: "Underline", icon: Underline, run: (e) => e.chain().focus().toggleUnderline().run(), active: (e) => e.isActive("underline") },
  { label: "Bullet list", icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { label: "Numbered list", icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { label: "Undo", icon: Undo2, run: (e) => e.chain().focus().undo().run() },
  { label: "Redo", icon: Redo2, run: (e) => e.chain().focus().redo().run() },
];

/**
 * Editor for a website's legal pages. It offers only what TeachApp keeps when it shows them
 * (lib/rich-text.ts there): headings, lists, bold, italic and underline. Links and images would be dropped.
 * `initialContent` is read once; give the editor a new key to load other text.
 */
export const StorePageEditor = ({
  initialContent,
  labelledBy,
  disabled,
  onChange,
}: {
  initialContent: string;
  labelledBy: string;
  disabled: boolean;
  onChange: (html: string) => void;
}) => {
  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false, strike: false, code: false, codeBlock: false, horizontalRule: false }),
    ],
    content: initialContent,
    editorProps: { attributes: { class: styles.content, role: "textbox", "aria-multiline": "true", "aria-labelledby": labelledBy } },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => (current ? TOOLS.map((tool) => tool.active?.(current) ?? false) : []),
  });

  return (
    <div className={styles.frame}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
        {TOOLS.map((tool, index) => (
          <Button
            key={tool.label}
            size="icon-sm"
            variant={active?.[index] ? "secondary" : "ghost"}
            aria-label={tool.label}
            title={tool.label}
            aria-pressed={tool.active ? Boolean(active?.[index]) : undefined}
            disabled={!editor || disabled}
            onClick={() => editor && tool.run(editor)}
          >
            <tool.icon size={16} aria-hidden="true" />
          </Button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
};
