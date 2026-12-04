import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, AlignLeft, ArrowLeft, Download, Eye, FileText, Layers, Star } from 'lucide-react';
import { useStudentPurchasesQuery } from '../helpers/useShopQuery';
import { useStudentShopFiles } from '../helpers/useStudentShopFiles';
import { useStudyNoteDownload } from '../helpers/useStudyNoteDownload';
import type { OutputType as StudentShopFiles } from '../endpoints/student/shop/files_GET.schema';
import type { StudyNoteTextSummary } from '../endpoints/shop/details_GET.schema';
import { ReviewDialog } from '../components/ReviewDialog';
import { StudentShopPdfViewer } from '../components/StudentShopPdfViewer';
import { NoteTextDialog } from '../components/NoteTextDialog';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { ConsoleListEmpty } from '../components/ConsoleListEmpty';
import { DownloadInfoButton } from '../components/DownloadInfoButton';
import styles from './student.shop.$productId.module.css';

export default function StudentShopProductDetailPage() {
  const { productId: productIdStr } = useParams<{ productId: string }>();
  const productId = productIdStr ? parseInt(productIdStr, 10) : undefined;

  const { data, isFetching, error, refetch } = useStudentPurchasesQuery();
  const purchase = data?.purchases.find((p) => p.productId === productId);

  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [activeFile, setActiveFile] = useState<{ id: number; title: string } | null>(null);
  const [activeText, setActiveText] = useState<StudyNoteTextSummary | null>(null);

  const { data: filesData, isFetching: isFilesFetching } = useStudentShopFiles(productId);
  const downloadMutation = useStudyNoteDownload();
  const canDownload = !!filesData?.allowDownload;

  const formatBytes = (bytes: number | null) => {
    if (!bytes) return null;
    const mb = bytes / (1024 * 1024);
    if (mb < 1) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }
    return `${mb.toFixed(1)} MB`;
  };

  type FileEntry = StudentShopFiles['files'][number];

  const renderFile = (file: FileEntry) => (
    <div key={`file-${file.id}`} className={styles.fileItem}>
      <div className={styles.fileItemIcon}>
        <FileText size={18} />
      </div>
      <div className={styles.fileItemInfo}>
        <span className={styles.fileItemTitle}>{file.title}</span>
        <div className={styles.fileItemMeta}>
          {file.pageCount && <span>{file.pageCount} pages</span>}
          {canDownload && file.pageCount && file.fileSizeBytes && <span>&bull;</span>}
          {canDownload && file.fileSizeBytes && <span>{formatBytes(file.fileSizeBytes)}</span>}
        </div>
      </div>
      <div className={styles.fileActions}>
        {canDownload && purchase && (
          <button
            type="button"
            className={styles.fileDownloadButton}
            onClick={() => downloadMutation.mutate({ productId: purchase.productId, fileId: file.id })}
            disabled={downloadMutation.isPending}
          >
            <Download size={16} />
            {downloadMutation.isPending && downloadMutation.variables?.fileId === file.id
              ? 'Preparing...'
              : 'Download'}
          </button>
        )}
        <button
          className={styles.fileViewButton}
          onClick={() => setActiveFile({ id: file.id, title: file.title })}
        >
          <Eye size={16} />
          Read
        </button>
      </div>
    </div>
  );

  const renderText = (text: StudyNoteTextSummary) => (
    <div key={`text-${text.id}`} className={styles.fileItem}>
      <div className={`${styles.fileItemIcon} ${styles.textItemIcon}`}>
        <AlignLeft size={18} />
      </div>
      <div className={styles.fileItemInfo}>
        <span className={styles.fileItemTitle}>{text.title}</span>
        <div className={styles.fileItemMeta}>
          <span>Text note</span>
          {text.wordCount > 0 && <span>&bull;</span>}
          {text.wordCount > 0 && <span>{Math.max(1, Math.round(text.wordCount / 200))} min read</span>}
        </div>
      </div>
      <div className={styles.fileActions}>
        <button className={styles.fileViewButton} onClick={() => setActiveText(text)}>
          <Eye size={16} />
          Read
        </button>
      </div>
    </div>
  );

  // Notes with chapters list each chapter's PDFs and texts under its name, in
  // the teacher's order; a PDF without a chapter goes under "More files".
  const renderContents = (data: StudentShopFiles) => {
    const sections = data.sections ?? [];
    if (sections.length === 0) return data.files.map(renderFile);
    const known = new Set(sections.map((s) => s.id));
    const groups = [
      ...sections.map((s) => ({ id: s.id, title: s.title })),
      { id: -1, title: 'More files' },
    ];
    return groups.map((group, index) => {
      const rows = [
        ...data.files
          .filter((f) => (group.id === -1 ? !f.sectionId || !known.has(f.sectionId) : f.sectionId === group.id))
          .map((file) => ({ orderIndex: file.orderIndex, node: renderFile(file) })),
        ...(data.texts ?? [])
          .filter((t) => t.sectionId === group.id)
          .map((text) => ({ orderIndex: text.orderIndex, node: renderText(text) })),
      ].sort((a, b) => a.orderIndex - b.orderIndex);
      if (rows.length === 0) return null;
      return (
        <section key={group.id} className={styles.chapterGroup} aria-label={group.title}>
          <h2 className={styles.chapterHeading}>
            {group.id !== -1 && <span className={styles.chapterNumber} aria-hidden="true">{index + 1}</span>}
            {group.title}
          </h2>
          {rows.map((row) => row.node)}
        </section>
      );
    });
  };

  if (isFetching) {
    return (
      <div className={styles.page}>
        <Skeleton className={styles.headerSkeleton} />
        <Skeleton className={styles.itemSkeleton} />
        <Skeleton className={styles.itemSkeleton} />
        <Skeleton className={styles.itemSkeleton} />
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        <Link to="/student/shop" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to study notes
        </Link>
        <ConsoleListEmpty
          tone="error"
          icon={<AlertTriangle size={24} />}
          title="Could not load these notes"
          description="Check your connection and try again."
        >
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </ConsoleListEmpty>
      </div>
    );
  }

  if (!purchase) {
    return (
      <div className={styles.page}>
        <Link to="/student/shop" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to study notes
        </Link>
        <ConsoleListEmpty
          icon={<Layers size={24} />}
          title="Could not open these notes"
          description="They may have been removed, or they belong to another account."
        >
          <Button asChild variant="outline">
            <Link to="/student/shop">Go to your study notes</Link>
          </Button>
        </ConsoleListEmpty>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>{`${purchase.title} | Study notes | Testkart`}</title>
        <meta name="description" content={`Read the files in ${purchase.title} inside Testkart.`} />
      </Helmet>
      <div className={styles.page}>
        <Link to="/student/shop" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to study notes
        </Link>

        <div className={styles.headerCard}>
          <div className={styles.cardHeader}>
            <div className={styles.iconContainer}>
              <Layers size={24} />
            </div>
            <div className={styles.headerContent}>
              <span className={styles.category}>{purchase.category}</span>
              <h1 className={styles.title}>{purchase.title}</h1>
              <div className={styles.meta}>
                <span>By {purchase.teacherName}</span>
                <span className={styles.metaDivider} aria-hidden="true">&bull;</span>
                <span>{purchase.fileCount} files</span>
              </div>
            </div>
          </div>

          <div className={styles.headerFooter}>
            <button className={styles.reviewButton} onClick={() => setIsReviewOpen(true)}>
              <Star size={14} fill={purchase.hasReviewed ? 'currentColor' : 'none'} />
              {purchase.hasReviewed ? 'Edit your review' : 'Write a review'}
            </button>
          </div>
        </div>

        {/* Files open in the reader. A Download action per file, and the file
            size beside it, appear only when the teacher opted this note in
            (allow_download); otherwise a read-online notice heads the list. */}
        <div className={styles.fileList}>
          {!isFilesFetching && filesData && !canDownload && filesData.files.length > 0 && (
            <div className={styles.readOnlyNotice} role="note">
              <span className={styles.readOnlyNoticeIcon} aria-hidden="true">
                <Eye size={16} />
              </span>
              <div>
                <p className={styles.readOnlyNoticeTitle}>Read online only</p>
                <p className={styles.readOnlyNoticeText}>
                  The teacher has turned off downloads for these notes. You can read every file here on Testkart, anytime.
                </p>
              </div>
              <DownloadInfoButton
                productId={purchase.productId}
                status={purchase.downloadRequestStatus === 'approved' ? null : purchase.downloadRequestStatus}
                teacherName={purchase.teacherName}
              />
            </div>
          )}
          {isFilesFetching ? (
            <>
              <Skeleton className={styles.itemSkeleton} />
              <Skeleton className={styles.itemSkeleton} />
            </>
          ) : filesData?.files && filesData.files.length > 0 ? (
            renderContents(filesData)
          ) : (
            <div className={styles.stateBlock}>
              <span className={styles.stateIcon} aria-hidden="true">
                <FileText size={20} />
              </span>
              <h2 className={styles.stateTitle}>No files here yet</h2>
              <p className={styles.stateHint}>The teacher will add them soon.</p>
            </div>
          )}
        </div>

        <StudentShopPdfViewer
          isOpen={!!activeFile}
          onClose={() => setActiveFile(null)}
          productId={purchase.productId}
          fileId={activeFile?.id}
          title={activeFile?.title ?? purchase.title}
        />

        <NoteTextDialog productId={purchase.productId} text={activeText} onClose={() => setActiveText(null)} />

        <ReviewDialog
          isOpen={isReviewOpen}
          onClose={() => setIsReviewOpen(false)}
          digitalProductId={purchase.productId}
          productSlug={purchase.slug}
          testPackageTitle={purchase.title}
          initialRating={purchase.reviewRating}
          initialReviewText={purchase.reviewText}
        />
      </div>
    </>
  );
}
