import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Star } from "lucide-react";
import { useExamEducatorsQuery } from "../helpers/useExamEducators";
import { educatorPhotoUrl } from "../helpers/educatorPhoto";
import { formatStatCount } from "../helpers/teacherProfileStats";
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
  const hasReviews = educator.rating != null && educator.reviewsCount > 0;

  return (
    <li className={styles.item}>
      <Link to={`/expert/${educator.slug}`} className={styles.card}>
        <span className={styles.arrow} aria-hidden="true">
          <ArrowRight size={15} />
        </span>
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

        <span className={styles.body}>
          <span className={styles.nameRow}>
            <span>{educator.displayName}</span>
            <VerifiedBadge isVerified={educator.isVerified} size="xs" />
          </span>

          {hasReviews && (
            <span className={styles.reviews}>
              <Star size={14} aria-hidden="true" className={styles.star} />
              <span className={styles.reviewsValue}>{educator.rating!.toFixed(1)}</span>
              <span className={styles.reviewsCount}>
                ({formatStatCount(educator.reviewsCount)} {educator.reviewsCount === 1 ? "review" : "reviews"})
              </span>
            </span>
          )}

          <span className={styles.stats}>
            <span className={styles.stat}>
              <span className={styles.statValue}>{formatStatCount(educator.resourceCount)}</span>
              <span className={styles.statLabel}>{educator.resourceCount === 1 ? "Resource" : "Resources"}</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue}>{formatStatCount(educator.followerCount)}</span>
              <span className={styles.statLabel}>{educator.followerCount === 1 ? "Follower" : "Followers"}</span>
            </span>
          </span>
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
 * content listed under this exam. Each card shows the teacher's photo full
 * width across the top, then centred name, their rating and review count
 * (only when they have reviews) and their resource and follower counts; the whole card links to their profile
 * (/expert/:slug).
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
