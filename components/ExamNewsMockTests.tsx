import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardCheck, Star } from "lucide-react";
import { examNewsMockTestsKey, getExamNewsMockTests, type ExamNewsMockTest } from "../endpoints/exam-news/mock-tests_GET.schema";
import { VerifiedBadge } from "./VerifiedBadge";
import styles from "./ExamNewsMockTests.module.css";

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

const SeriesCard: React.FC<{ test: ExamNewsMockTest }> = ({ test }) => {
  const [broken, setBroken] = useState(false);
  const hasFreeTest = !test.price.isFree && test.freeTestsCount > 0;
  return (
    <li className={styles.item}>
      <Link to={test.href} className={styles.card}>
        {test.thumbnailUrl && !broken ? (
          <img src={test.thumbnailUrl} alt="" className={styles.thumb} loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <span className={`${styles.thumb} ${styles.thumbTile}`} aria-hidden="true">
            <ClipboardCheck size={26} />
          </span>
        )}
        <div className={styles.body}>
          <h3 className={styles.name} title={test.title}>
            {test.title}
          </h3>
          <span className={styles.teacher}>
            <span className={styles.teacherName}>{test.teacherName}</span>
            <VerifiedBadge isVerified={test.teacherIsVerified} size="sm" />
            {!!test.rating && (
              <span className={styles.rating}>
                <Star size={12} fill="currentColor" aria-hidden="true" /> {test.rating.toFixed(1)}
              </span>
            )}
          </span>
          <span className={styles.facts}>
            {[count(test.totalTests, "test", "tests"), test.questionCount > 0 && count(test.questionCount, "question", "questions")]
              .filter(Boolean)
              .join(", ")}
          </span>
          {hasFreeTest && <span className={styles.free}>{count(test.freeTestsCount, "free test", "free tests")} to try</span>}
          <span className={styles.footer}>
            <span className={styles.price}>
              <strong>{test.price.priceLabel}</strong>
              {test.price.originalPriceLabel && <s>{test.price.originalPriceLabel}</s>}
            </span>
            <span className={styles.cta}>
              {test.price.isFree ? "Start free" : hasFreeTest ? "Try free" : "View series"}
              <ArrowRight size={14} aria-hidden="true" />
            </span>
          </span>
        </div>
      </Link>
    </li>
  );
};

/** Mock test series for the exam a story covers, shown after its text. Draws nothing without a match. */
export const ExamNewsMockTests: React.FC<{ slug: string }> = ({ slug }) => {
  const { data } = useQuery({
    queryKey: examNewsMockTestsKey(slug),
    queryFn: () => getExamNewsMockTests({ slug }),
    staleTime: 5 * 60 * 1000,
  });
  if (!data?.match || data.tests.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="en-mock-tests" data-match={data.match}>
      <header className={styles.header}>
        <h2 id="en-mock-tests" className={styles.title}>
          {data.label} mock test series
        </h2>
        {data.total > data.tests.length && (
          <Link to={data.viewAllHref} className={styles.viewAll} aria-label={`View all ${data.label} mock test series`}>
            View all <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </header>
      <ul className={styles.grid} data-count={data.tests.length}>
        {data.tests.map((test) => (
          <SeriesCard key={test.id} test={test} />
        ))}
      </ul>
    </section>
  );
};