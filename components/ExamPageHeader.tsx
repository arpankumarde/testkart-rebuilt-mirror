import React from "react";
import styles from "./ExamPageHeader.module.css";

interface ExamPageHeaderProps {
  // Small pill above the title — the exam's category on every exam page.
  badge?: string | null;
  title: string;
  description?: string | null;
  // Compact pill buttons (Share, Print), shown top-right on desktop.
  actions?: React.ReactNode;
  // The product tabs (ExamProductTabs), attached flush to the header's
  // bottom edge so the two read as one card. Renders nothing when the exam
  // has no products, and the card simply ends after the header.
  tabs?: React.ReactNode;
  // While the next section loads (ExamSectionLayout): the badge and tabs
  // stay, the title, description and actions become skeletons sized like
  // the real ones. `loadingDescription` adds the description line.
  loading?: boolean;
  loadingDescription?: boolean;
}

// The one header used by every /exams/:examSlug page (Overview, the product
// listing tabs and the Important Links content pages), so they share the
// same layout, type scale, spacing and surface.
export const ExamPageHeader: React.FC<ExamPageHeaderProps> = ({
  badge,
  title,
  description,
  actions,
  tabs,
  loading = false,
  loadingDescription = false,
}) => (
  <div className={styles.root}>
    <header className={styles.header} aria-busy={loading || undefined}>
      <span className={styles.decor} aria-hidden="true">
        <span className={styles.decorBlob} />
        <span className={styles.decorRing} />
        <svg className={styles.decorSparkle} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 1.5c.6 4.9 2.6 7.9 7.5 9-4.9 1.1-6.9 4.1-7.5 9-.6-4.9-2.6-7.9-7.5-9 4.9-1.1 6.9-4.1 7.5-9z" />
        </svg>
        <svg className={styles.decorSquiggle} viewBox="0 0 48 14" fill="none">
          <path
            d="M2 9c4-6 8-6 11 0s8 6 11 0 8-6 11 0 8 6 11 0"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <div className={styles.content}>
        {badge && <span className={styles.badge}>{badge}</span>}
        {loading ? (
          <div className={styles.titleSkeleton} role="status">
            <span className={styles.srOnly}>Loading section</span>
            <span className={`${styles.skeletonLine} ${styles.skeletonLineLong}`} aria-hidden="true" />
            <span className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} aria-hidden="true" />
            {loadingDescription && <span className={styles.skeletonDescription} aria-hidden="true" />}
          </div>
        ) : (
          <>
            <h1 className={styles.title}>{title}</h1>
            {description && <p className={styles.description}>{description}</p>}
          </>
        )}
      </div>
      {loading ? (
        <div className={styles.actions} aria-hidden="true">
          <span className={`${styles.skeletonAction} ${styles.skeletonShare}`} />
          <span className={`${styles.skeletonAction} ${styles.skeletonPrint}`} />
        </div>
      ) : (
        actions && <div className={styles.actions}>{actions}</div>
      )}
    </header>
    {tabs}
  </div>
);
