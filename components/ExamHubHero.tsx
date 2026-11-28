import React from "react";
import { CalendarCheck, GraduationCap, Sparkles, Target } from "lucide-react";
import styles from "./ExamHubHero.module.css";

// One illustration for every exam page: a student preparing on a laptop among
// mock test, progress and trophy doodles, cut out on a transparent ground.
const HERO_ART_SRC = "/_cdn/static/37101436-1967-4088-9699-59c71141c07b-exam-hero-cutout.webp";

// Fixed to India time so the server render and the browser print the same day.
const updatedFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

interface ExamHubHeroProps {
  categoryName: string;
  title: string;
  description: string | null;
  // When the page's content was last published, shown as an "Updated" pill.
  updatedAt?: Date | string | null;
  // Share / Print, shown as pills under the description.
  actions?: React.ReactNode;
  // While the next exam page loads (ExamSectionLayout): the badge and artwork
  // stay, the title, description and actions become skeleton bars.
  // `loadingDescription` adds the description bar.
  loading?: boolean;
  loadingDescription?: boolean;
}

// "UGC NET 2026: Exam Date, ..." -> ["UGC NET 2026", "Exam Date, ..."], so the
// exam name leads on its own line and the rest sits under it in brand text.
// The separator stays in the heading's text for crawlers and screen readers.
function splitTitle(title: string): { head: string; sep: string; tail: string } {
  const match = title.match(/^(.{3,80}?)(:|\s[-|]\s)\s*(.+)$/);
  if (!match) return { head: title, sep: "", tail: "" };
  return { head: match[1].trim(), sep: match[2].trim(), tail: match[3].trim() };
}

/**
 * The hero of every /exams/:examSlug page (hub, informational pages and
 * product listings): category and "Updated" pills, the page title as a
 * two-tone headline with a highlighter stroke (the page's own h1), the
 * description and Share / Print, with the shared exam illustration on a
 * curved mint panel on the right from tablet width up.
 */
export const ExamHubHero: React.FC<ExamHubHeroProps> = ({
  categoryName,
  title,
  description,
  updatedAt,
  actions,
  loading = false,
  loadingDescription = false,
}) => {
  const { head, sep, tail } = splitTitle(title);
  const updated = updatedAt ? new Date(updatedAt) : null;
  const showUpdated = !loading && !!updated && !Number.isNaN(updated.getTime());

  return (
    <section className={styles.hero} aria-busy={loading || undefined}>
      <span className={styles.decor} aria-hidden="true">
        <span className={styles.decorBlob} />
        <span className={styles.decorRing} />
      </span>

      <div className={styles.copy}>
        <div className={styles.metaRow}>
          <span className={styles.badge}>
            <GraduationCap size={14} aria-hidden="true" />
            {categoryName}
          </span>
          {showUpdated && (
            <span className={styles.updated}>
              <CalendarCheck size={14} aria-hidden="true" />
              Updated <time dateTime={updated!.toISOString()}>{updatedFormatter.format(updated!)}</time>
            </span>
          )}
        </div>
        {loading ? (
          <div className={styles.skeleton} role="status">
            <span className={styles.srOnly}>Loading page</span>
            <span className={`${styles.skeletonBar} ${styles.skeletonHead}`} aria-hidden="true" />
            <span className={`${styles.skeletonBar} ${styles.skeletonTail}`} aria-hidden="true" />
            {loadingDescription && (
              <span className={`${styles.skeletonBar} ${styles.skeletonText}`} aria-hidden="true" />
            )}
            <span className={styles.skeletonActions} aria-hidden="true">
              <span className={`${styles.skeletonBar} ${styles.skeletonPill}`} />
              <span className={`${styles.skeletonBar} ${styles.skeletonPill}`} />
            </span>
          </div>
        ) : (
          <>
            <h1 className={styles.title}>
              <span className={styles.titleHead}>
                {head}
                {sep && <span className={styles.srOnly}>{sep}</span>}
              </span>
              {tail && (
                <>
                  {" "}
                  <span className={styles.titleTail}>{tail}</span>
                </>
              )}
            </h1>
            {description && <p className={styles.description}>{description}</p>}

            {actions && <div className={styles.actions}>{actions}</div>}
          </>
        )}
      </div>

      <div className={styles.art} aria-hidden="true">
        <span className={styles.artPanel} />
        <svg className={styles.dots} viewBox="0 0 70 46" fill="currentColor">
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2, 3, 4, 5].map((col) => <circle key={`${row}-${col}`} cx={5 + col * 12} cy={5 + row * 12} r={2.4} />)
          )}
        </svg>
        <img
          className={styles.artImage}
          src={HERO_ART_SRC}
          alt=""
          width={720}
          height={702}
          loading="eager"
          decoding="async"
        />
        <span className={`${styles.float} ${styles.floatTop}`}>
          <Sparkles size={18} />
        </span>
        <span className={`${styles.float} ${styles.floatBottom}`}>
          <Target size={18} />
        </span>
        <svg className={styles.spark} viewBox="0 0 40 32" fill="none">
          <path d="M6 22 L13 9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M17 26 L30 14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M22 30 L36 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
    </section>
  );
};
