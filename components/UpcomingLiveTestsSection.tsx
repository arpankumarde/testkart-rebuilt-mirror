import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { LiveTestCard } from "./LiveTestCard";
import { LuckyDwarfSectionPeek, sectionPeekHost } from "./LuckyDwarfSectionPeek";
import { useLiveTestsQuery } from "../helpers/useLiveTestsQuery";
import { LIVE_TESTS_PATH } from "../helpers/liveTestRoutes";
import { PEEK_ROW_MIN } from "../helpers/luckyDwarfs";
import styles from "./UpcomingLiveTestsSection.module.css";

interface UpcomingLiveTestsSectionProps {
  title: string;
  /** Only live tests listed under this exam. */
  examSlug?: string;
  limit?: number;
  className?: string;
}

/**
 * Live tests running now or coming up, for the pages most visitors land on.
 * Renders nothing while loading and when there are none, so it never leaves
 * an empty block on an exam or mock test page.
 */
export const UpcomingLiveTestsSection: React.FC<UpcomingLiveTestsSectionProps> = ({
  title,
  examSlug,
  limit = 3,
  className,
}) => {
  const live = useLiveTestsQuery({ status: "live", examSlug, limit });
  const upcoming = useLiveTestsQuery({ status: "upcoming", examSlug, limit });

  const stillLoading = (live.isFetching && !live.data) || (upcoming.isFetching && !upcoming.data);
  if (stillLoading) return null;

  // Scheduled tests first (running, then coming up); tests with no start time
  // stay open for weeks, so they fill whatever room is left.
  const running = live.data?.tests ?? [];
  const seen = new Set<number>();
  const tests = [
    ...running.filter((test) => test.startTime !== null),
    ...(upcoming.data?.tests ?? []),
    ...running.filter((test) => test.startTime === null),
  ]
    .filter((test) => (seen.has(test.id) ? false : (seen.add(test.id), true)))
    .slice(0, limit);

  if (tests.length === 0) return null;

  return (
    <section className={`${styles.section} ${className || ""}`} aria-label={title}>
      <div className={`${styles.head} ${sectionPeekHost}`}>
        <h2 className={styles.title}>{title}</h2>
        <Link to={LIVE_TESTS_PATH} className={styles.viewAll}>
          All live tests <ArrowRight size={14} aria-hidden="true" />
        </Link>
        {tests.length >= PEEK_ROW_MIN && <LuckyDwarfSectionPeek spot="live" />}
      </div>
      <div className={styles.grid}>
        {tests.map((test) => (
          <LiveTestCard key={test.id} liveTest={test} />
        ))}
      </div>
    </section>
  );
};