import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock } from "lucide-react";
import { useExamNewsLatest } from "../helpers/useExamNewsPublic";
import { examNewsPublicMeta } from "../helpers/examNewsPublicMeta";
import { examNewsApplyWindow } from "../helpers/examNewsApplyWindow";
import { currentAffairsMeta } from "../helpers/currentAffairsMeta";
import { EXAM_NEWS_TYPE_ICONS } from "../helpers/examNewsIcons";
import type { LatestExamNewsCard } from "../endpoints/exam-news/latest_GET.schema";
import { ExamNewsTypeBadge } from "./ExamNewsListItem";
import styles from "./HomepageExamNews.module.css";

const PublishedOn = ({ item }: { item: LatestExamNewsCard }) =>
  item.publishedAt ? (
    <span className={styles.date}>
      Posted <time dateTime={new Date(item.publishedAt).toISOString()}>{examNewsPublicMeta.formatDate(item.publishedAt)}</time>
    </span>
  ) : null;

const ApplyChip = ({ item, today }: { item: LatestExamNewsCard; today: string | null }) => {
  const status = examNewsApplyWindow.status(item, today);
  if (!status) return null;
  return (
    <span className={`${styles.chip} ${styles[status.tone]}`}>
      <CalendarClock size={13} aria-hidden="true" />
      {status.label}
    </span>
  );
};

const Picture = ({ item, className }: { item: LatestExamNewsCard; className: string }) => {
  const TypeIcon = EXAM_NEWS_TYPE_ICONS[item.newsType];
  return (
    <div className={`${styles.picture} ${className}`}>
      {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" loading="lazy" decoding="async" /> : <TypeIcon aria-hidden="true" />}
    </div>
  );
};

/**
 * The homepage's "Latest exam news": the newest story large, the next ones as a list, each with
 * where its applications stand. Server-rendered through helpers/examNewsLatestPrefetch, so crawlers
 * reach the stories through normal links. Renders nothing while loading, on error or with no stories.
 */
export const HomepageExamNews: React.FC = () => {
  const { data } = useExamNewsLatest(undefined, examNewsPublicMeta.LATEST_ON_HOMEPAGE);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(currentAffairsMeta.istToday()), []);

  if (!data || data.rows.length === 0) return null;
  const [lead, ...others] = data.rows;

  return (
    <section className={styles.section} aria-labelledby="homepage-exam-news">
      <div className={styles.header}>
        <h2 id="homepage-exam-news" className={styles.heading}>
          Latest exam news
        </h2>
        <Link to={examNewsPublicMeta.HUB_PATH} className={styles.allLink}>
          All exam news <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className={`${styles.layout} ${others.length === 0 ? styles.single : ""}`}>
        <article className={`${styles.story} ${styles.lead}`}>
          <Picture item={lead} className={styles.leadPicture} />
          <div className={styles.leadBody}>
            <div className={styles.meta}>
              <ExamNewsTypeBadge type={lead.newsType} className={styles.leadBadge} />
              <PublishedOn item={lead} />
            </div>
            <h3 className={styles.leadTitle}>
              <Link to={examNewsPublicMeta.storyPath(lead.slug)} className={styles.storyLink}>
                {lead.title}
              </Link>
            </h3>
            {lead.summary && <p className={styles.summary}>{lead.summary}</p>}
            <div className={styles.leadFooter}>
              <ApplyChip item={lead} today={today} />
              <span className={styles.read} aria-hidden="true">
                Read update <ArrowRight size={16} />
              </span>
            </div>
          </div>
        </article>

        {others.length > 0 && (
          <ul className={styles.list}>
            {others.map((item) => (
              <li key={item.id} className={`${styles.story} ${styles.row}`}>
                <Picture item={item} className={styles.rowPicture} />
                <div className={styles.rowBody}>
                  <h3 className={styles.rowTitle}>
                    <Link to={examNewsPublicMeta.storyPath(item.slug)} className={styles.storyLink}>
                      {item.title}
                    </Link>
                  </h3>
                  <div className={styles.meta}>
                    {/* Nearly every story is a notification, so only the other types are labelled. */}
                    {item.newsType !== "notification" && <ExamNewsTypeBadge type={item.newsType} />}
                    <ApplyChip item={item} today={today} />
                    <PublishedOn item={item} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};