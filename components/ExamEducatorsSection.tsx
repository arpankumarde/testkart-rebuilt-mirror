import React from "react";
import { Link } from "react-router-dom";
import { useExamEducatorsQuery } from "../helpers/useExamEducators";
import { educatorPhotoUrl } from "../helpers/educatorPhoto";
import { VerifiedBadge } from "./VerifiedBadge";
import type { ExamEducator } from "../endpoints/exams/educators_GET.schema";
import styles from "./ExamEducatorsSection.module.css";

const initialsOf = (name: string) =>
  name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

const EducatorCard: React.FC<{ educator: ExamEducator }> = ({ educator }) => {
  const [imageFailed, setImageFailed] = React.useState(false);
  const showImage = !!educator.avatarUrl && !imageFailed;

  return (
    <li className={styles.item}>
      <Link to={`/expert/${educator.slug}`} className={styles.card}>
        <span className={styles.photo}>
          {showImage ? (
            <img
              src={educatorPhotoUrl(educator.avatarUrl!, 480)}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className={styles.initials} aria-hidden="true">
              {initialsOf(educator.displayName)}
            </span>
          )}
        </span>

        <span className={styles.nameRow}>
          <span className={styles.name}>{educator.displayName}</span>
          <VerifiedBadge isVerified={educator.isVerified} size="xs" />
        </span>
      </Link>
    </li>
  );
};

interface ExamEducatorsSectionProps {
  examSlug: string;
  examName: string;
}

/**
 * "Discover educators" on the exam hub: at most five teachers with published
 * content listed under this exam. Each card is a square photo with the
 * teacher's name below, linking to their profile (/expert/:slug).
 * Admins can pick and order them per exam from Exam content; otherwise
 * helpers/fetchExamEducatorsServer ranks the top five, verified teachers
 * first. Cards keep the server's order. Renders nothing while loading, on
 * error or when the exam has no eligible educators.
 */
export const ExamEducatorsSection: React.FC<ExamEducatorsSectionProps> = ({ examSlug, examName }) => {
  const { data } = useExamEducatorsQuery(examSlug);
  const educators = data?.educators ?? [];

  if (educators.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="exam-educators-title">
      <div className={styles.head}>
        <h2 id="exam-educators-title" className={styles.title}>
          Discover educators
        </h2>
        <p className={styles.subtitle}>
          Teachers creating {examName} courses, mock tests and notes on Testkart. View a profile to see everything
          they offer.
        </p>
      </div>

      <ul className={styles.grid}>
        {educators.map((educator) => (
          <EducatorCard key={educator.id} educator={educator} />
        ))}
      </ul>
    </section>
  );
};
