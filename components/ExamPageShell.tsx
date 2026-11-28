import React from "react";
import { ExamInfoChips, getExamInfoLinks } from "./ExamPageNav";
import type { ExamContentPageType } from "../helpers/examContentTypes";
import styles from "./ExamPageShell.module.css";

interface ExamPageShellProps {
  examSlug: string;
  // Label for the "Explore <exam>" chip row.
  examName?: string;
  // URL segment of the informational page being shown ("syllabus"); null on
  // the hub. Product pages pass their own slug, which simply matches nothing.
  currentSlug: string | null;
  publishedPageTypes: ExamContentPageType[];
  customPages?: { slug: string; label: string }[];
  // True while the content query that supplies publishedPageTypes is still
  // loading - the chip row shows skeleton chips so the layout doesn't jump.
  linksLoading?: boolean;
  breadcrumb: React.ReactNode;
  header: React.ReactNode;
  // The resource strip (ExamProductTabs variant="strip") under the chip row.
  strip?: React.ReactNode;
  children: React.ReactNode;
}

// Shared layout for every /exams/:examSlug page: breadcrumb, the hero, the
// "Explore <exam>" chip row (Important Links), the resource strip, then the
// page's own content at full width.
export const ExamPageShell: React.FC<ExamPageShellProps> = ({
  examSlug,
  examName = "",
  currentSlug,
  publishedPageTypes,
  customPages = [],
  linksLoading = false,
  breadcrumb,
  header,
  strip,
  children,
}) => {
  const links = getExamInfoLinks(publishedPageTypes, customPages);

  return (
    <div className={styles.pageContainer}>
      {breadcrumb}
      <div className={styles.layout}>
        <div className={styles.headerArea}>{header}</div>
        {(linksLoading || links.length > 1) && (
          <ExamInfoChips
            examSlug={examSlug}
            examName={examName}
            currentSlug={currentSlug}
            links={links}
            isLoading={linksLoading}
          />
        )}
        {strip}
        <div className={styles.mainArea}>{children}</div>
      </div>
    </div>
  );
};
