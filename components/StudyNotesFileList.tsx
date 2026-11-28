import React from 'react';
import { Link } from 'react-router-dom';
import * as Accordion from '@radix-ui/react-accordion';
import { ChevronDown, Eye, FileText, Lock, FolderOpen, AlignLeft, ListChecks } from 'lucide-react';
import type {
  StudyNoteFileSummary,
  StudyNoteSectionSummary,
  StudyNoteTextSummary,
} from '../endpoints/shop/details_GET.schema';
import styles from './StudyNotesFileList.module.css';

interface StudyNotesFileListProps {
  className?: string;
  productId: number;
  files: StudyNoteFileSummary[];
  sections?: StudyNoteSectionSummary[];
  texts?: StudyNoteTextSummary[];
  isPurchased?: boolean;
  onPreview: (file: StudyNoteFileSummary) => void;
  onReadText: (text: StudyNoteTextSummary) => void;
}

const pagesLabel = (count: number) => `${count} ${count === 1 ? 'page' : 'pages'}`;

const formatSize = (bytes: number | null) => (bytes ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : null);

const readTime = (words: number) => `${Math.max(1, Math.round(words / 200))} min read`;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

type ChapterRow =
  | { kind: 'pdf'; orderIndex: number; file: StudyNoteFileSummary }
  | { kind: 'text'; orderIndex: number; text: StudyNoteTextSummary };

const LOOSE_FILES_ID = -1;

const ALL_FILES_ITEM = 'all-files';

// Public contents block on the study notes detail page, in CourseCurriculum's
// pastel accordion language. Notes with chapters list each chapter's PDFs and
// texts like course lessons; notes without chapters list every PDF in one
// "All files" section.
export const StudyNotesFileList: React.FC<StudyNotesFileListProps> = ({
  className,
  productId,
  files,
  sections = [],
  texts = [],
  isPurchased = false,
  onPreview,
  onReadText,
}) => {
  const totalPages = files.reduce((acc, file) => acc + (file.pageCount ?? 0), 0);
  const previewCount =
    files.filter((file) => (file.previewPages ?? 0) > 0).length + texts.filter((text) => text.isPreview).length;
  const hasChapters = sections.length > 0;

  return (
    <div className={`${styles.fileList} ${className || ''}`}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden="true">
            <span className={styles.headingBlob} />
            {hasChapters ? <ListChecks /> : <FolderOpen />}
          </span>
          <h2 className={styles.title}>
            {hasChapters ? "What's Inside" : files.length > 1 ? 'Files Included' : 'File Included'}
          </h2>
        </div>
        <div className={styles.summary}>
          {hasChapters && <span className={`${styles.summaryPill} ${styles.pillSky}`}>{plural(sections.length, 'chapter')}</span>}
          <span className={`${styles.summaryPill} ${hasChapters ? styles.pillLavender : styles.pillSky}`}>
            {plural(files.length, hasChapters ? 'PDF' : 'file')}
          </span>
          {texts.length > 0 && <span className={`${styles.summaryPill} ${styles.pillMint}`}>{plural(texts.length, 'text note')}</span>}
          {totalPages > 0 && !hasChapters && (
            <span className={`${styles.summaryPill} ${styles.pillLavender}`}>{pagesLabel(totalPages)}</span>
          )}
          {previewCount > 0 && !isPurchased && (
            <span className={`${styles.summaryPill} ${styles.pillButter}`}>
              {previewCount === files.length + texts.length ? 'Free preview on everything' : `${previewCount} free to preview`}
            </span>
          )}
        </div>
      </div>

      {hasChapters
        ? renderChapters({ productId, files, sections, texts, isPurchased, onPreview, onReadText })
        : renderFiles({ productId, files, isPurchased, onPreview })}
    </div>
  );
};

function renderChapters({
  productId,
  files,
  sections,
  texts,
  isPurchased,
  onPreview,
  onReadText,
}: Required<Pick<StudyNotesFileListProps, 'productId' | 'files' | 'sections' | 'texts' | 'isPurchased' | 'onPreview' | 'onReadText'>>) {
  const known = new Set(sections.map((s) => s.id));
  const looseFiles = files.filter((f) => !f.sectionId || !known.has(f.sectionId));
  const chapters = [
    ...sections,
    ...(looseFiles.length > 0 ? [{ id: LOOSE_FILES_ID, title: 'More files' }] : []),
  ];
  const rowsOf = (sectionId: number): ChapterRow[] =>
    [
      ...files
        .filter((f) => (sectionId === LOOSE_FILES_ID ? looseFiles.includes(f) : f.sectionId === sectionId))
        .map((file): ChapterRow => ({ kind: 'pdf', orderIndex: file.orderIndex, file })),
      ...texts
        .filter((t) => t.sectionId === sectionId)
        .map((text): ChapterRow => ({ kind: 'text', orderIndex: text.orderIndex, text })),
    ].sort((a, b) => a.orderIndex - b.orderIndex);

  const defaultOpen = chapters.slice(0, chapters.length <= 3 ? chapters.length : 1).map((c) => c.id.toString());

  return (
    <Accordion.Root type="multiple" defaultValue={defaultOpen} className={styles.accordionRoot}>
      {chapters.map((chapter, index) => {
        const rows = rowsOf(chapter.id);
        const pdfs = rows.filter((r) => r.kind === 'pdf').length;
        const textCount = rows.length - pdfs;
        return (
          <Accordion.Item key={chapter.id} value={chapter.id.toString()} className={styles.accordionItem}>
            <Accordion.Header className={styles.accordionHeader}>
              <Accordion.Trigger className={styles.accordionTrigger}>
                <span className={styles.fileInfo}>
                  <span className={styles.chapterNumber} aria-hidden="true">{index + 1}</span>
                  <span className={styles.fileTitle}>{chapter.title}</span>
                </span>
                <span className={styles.fileMeta}>
                  <span className={styles.pageCount}>
                    {[pdfs > 0 ? plural(pdfs, 'PDF') : '', textCount > 0 ? plural(textCount, 'text') : ''].filter(Boolean).join(', ')}
                  </span>
                  <ChevronDown className={styles.accordionChevron} aria-hidden />
                </span>
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content className={styles.accordionContent}>
              <ul className={styles.rowList}>
                {rows.map((row) =>
                  row.kind === 'pdf' ? (
                    <li key={`pdf-${row.file.id}`}>
                      {renderPdfRow(row.file, productId, isPurchased, onPreview)}
                    </li>
                  ) : (
                    <li key={`text-${row.text.id}`}>
                      {renderTextRow(row.text, isPurchased, onReadText)}
                    </li>
                  )
                )}
              </ul>
            </Accordion.Content>
          </Accordion.Item>
        );
      })}
    </Accordion.Root>
  );
}

function renderPdfRow(
  file: StudyNoteFileSummary,
  productId: number,
  isPurchased: boolean,
  onPreview: (file: StudyNoteFileSummary) => void
) {
  const previewPages = file.previewPages ?? 0;
  const details = [file.pageCount ? pagesLabel(file.pageCount) : null, formatSize(file.fileSizeBytes)]
    .filter(Boolean)
    .join(' - ');
  const info = rowInfo(<FileText size={16} aria-hidden="true" />, file.title, details);

  if (isPurchased && file.id > 0) {
    return (
      <Link to={`/student/shop/${productId}/read?file=${file.id}`} className={`${styles.row} ${styles.rowClickable}`}>
        {info}
        <span className={styles.rowMeta}>
          <span className={styles.openBadge}>Read</span>
        </span>
      </Link>
    );
  }
  if (previewPages > 0) {
    return (
      <button
        type="button"
        className={`${styles.row} ${styles.rowClickable}`}
        onClick={() => onPreview(file)}
        aria-label={`Preview ${file.title}`}
      >
        {info}
        <span className={styles.rowMeta}>
          <span className={styles.previewIcon} aria-hidden="true">
            <Eye size={15} />
          </span>
        </span>
      </button>
    );
  }
  return (
    <div className={styles.row}>
      {info}
      <span className={styles.rowMeta}>
        <Lock size={14} className={styles.lockIcon} aria-label="Locked" />
      </span>
    </div>
  );
}

// Icon, title and a muted details line (pages and size, or read time) under it.
function rowInfo(icon: React.ReactNode, title: string, details: string) {
  return (
    <span className={styles.rowInfo}>
      {icon}
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{title}</span>
        {details && <span className={styles.rowDetails}>{details}</span>}
      </span>
    </span>
  );
}

function renderTextRow(text: StudyNoteTextSummary, isPurchased: boolean, onReadText: (text: StudyNoteTextSummary) => void) {
  const details = text.wordCount > 0 ? `Text note - ${readTime(text.wordCount)}` : 'Text note';
  const info = rowInfo(<AlignLeft size={16} aria-hidden="true" />, text.title, details);

  if (isPurchased || text.isPreview) {
    return (
      <button
        type="button"
        className={`${styles.row} ${styles.rowClickable}`}
        onClick={() => onReadText(text)}
        aria-label={isPurchased ? undefined : `Preview ${text.title}`}
      >
        {info}
        <span className={styles.rowMeta}>
          {isPurchased ? (
            <span className={styles.openBadge}>Read</span>
          ) : (
            <span className={styles.previewIcon} aria-hidden="true">
              <Eye size={15} />
            </span>
          )}
        </span>
      </button>
    );
  }
  return (
    <div className={styles.row}>
      {info}
      <span className={styles.rowMeta}>
        <Lock size={14} className={styles.lockIcon} aria-label="Locked" />
      </span>
    </div>
  );
}

function renderFiles({
  productId,
  files,
  isPurchased,
  onPreview,
}: Required<Pick<StudyNotesFileListProps, 'productId' | 'files' | 'isPurchased' | 'onPreview'>>) {
  if (files.length === 0) return null;
  return (
    <Accordion.Root type="multiple" defaultValue={[ALL_FILES_ITEM]} className={styles.accordionRoot}>
      <Accordion.Item value={ALL_FILES_ITEM} className={styles.accordionItem}>
        <Accordion.Header className={styles.accordionHeader}>
          <Accordion.Trigger className={styles.accordionTrigger}>
            <span className={styles.fileInfo}>
              <span className={styles.fileIcon} aria-hidden="true">
                <FolderOpen />
              </span>
              <span className={styles.fileTitle}>All files</span>
            </span>
            <span className={styles.fileMeta}>
              <span className={styles.pageCount}>{plural(files.length, 'PDF')}</span>
              <ChevronDown className={styles.accordionChevron} aria-hidden />
            </span>
          </Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Content className={styles.accordionContent}>
          <ul className={styles.rowList}>
            {files.map((file, index) => (
              <li key={file.id}>
                {renderPdfRow({ ...file, title: file.title || `File ${index + 1}` }, productId, isPurchased, onPreview)}
              </li>
            ))}
          </ul>
        </Accordion.Content>
      </Accordion.Item>
    </Accordion.Root>
  );
}
