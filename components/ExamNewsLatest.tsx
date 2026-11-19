import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useExamNewsLatest } from "../helpers/useExamNewsPublic";
import { examNewsPublicMeta } from "../helpers/examNewsPublicMeta";
import { ExamNewsListItem } from "./ExamNewsListItem";
import styles from "./ExamNewsLatest.module.css";

interface ExamNewsLatestProps {
  /** On an exam page: that exam's stories, or the newest site-wide when it has none. */
  exam?: string;
  variant: "exam" | "home";
}

/**
 * "Latest news" block linking into Exam News from exam pages and the homepage. Server-rendered
 * through helpers/examNewsLatestPrefetch, so crawlers reach the stories through normal links.
 * Renders nothing while loading, on error or when there are no published stories.
 */
export const ExamNewsLatest: React.FC<ExamNewsLatestProps> = ({ exam, variant }) => {
  const limit = variant === "home" ? examNewsPublicMeta.LATEST_ON_HOMEPAGE : examNewsPublicMeta.LATEST_ON_EXAM_PAGE;
  const { data } = useExamNewsLatest(exam ? exam.toLowerCase() : undefined, limit);
  if (!data || data.rows.length === 0) return null;

  const title = data.scoped && data.exam ? `Latest ${data.exam.name} news` : "Latest exam news";
  const headingId = `exam-news-latest-${variant}`;

  return (
    <section className={`${styles.section} ${variant === "home" ? styles.home : styles.examPage}`} aria-labelledby={headingId}>
      <div className={styles.header}>
        <h2 id={headingId} className={styles.title}>
          {title}
        </h2>
        <Link to={examNewsPublicMeta.HUB_PATH} className={styles.allLink}>
          All exam news <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <ul className={styles.grid}>
        {data.rows.map((item) => (
          <li key={item.id} className={styles.card}>
            <ExamNewsListItem item={item} compact headingLevel="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
};