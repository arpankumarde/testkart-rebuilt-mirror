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
}

/**
 * "Latest news" block linking into Exam News from exam pages and articles. Server-rendered
 * through helpers/examNewsLatestPrefetch, so crawlers reach the stories through normal links.
 * Renders nothing while loading, on error or when there are no published stories. The homepage
 * has its own, components/HomepageExamNews.
 */
export const ExamNewsLatest: React.FC<ExamNewsLatestProps> = ({ exam }) => {
  const { data } = useExamNewsLatest(exam ? exam.toLowerCase() : undefined, examNewsPublicMeta.LATEST_ON_EXAM_PAGE);
  if (!data || data.rows.length === 0) return null;

  const title = data.scoped && data.exam ? `Latest ${data.exam.name} news` : "Latest exam news";

  return (
    <section className={styles.section} aria-labelledby="exam-news-latest">
      <div className={styles.header}>
        <h2 id="exam-news-latest" className={styles.title}>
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