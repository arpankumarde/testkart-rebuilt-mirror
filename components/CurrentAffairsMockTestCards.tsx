import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ClipboardList } from "lucide-react";
import type { PublicDigestCard } from "../endpoints/current-affairs/hub_GET.schema";
import { currentAffairsMeta } from "../helpers/currentAffairsMeta";
import {
  quizAttemptPath,
  quizCardPeriod,
  quizCardTitle,
  quizDayLabel,
  quizReadPath,
  quizTopics,
} from "../helpers/currentAffairsMockTests";
import { Skeleton } from "./Skeleton";
import styles from "./CurrentAffairsMockTestCards.module.css";

interface CurrentAffairsMockTestCardsProps {
  cards: PublicDigestCard[];
  /** "carousel" swipes sideways when narrow (homepage); "grid" wraps (the /mock-test listing). */
  layout: "carousel" | "grid";
  isLoading?: boolean;
  skeletonCount?: number;
}

/**
 * Compact current affairs test cards, shared by the homepage section and /mock-test. The page's
 * heading names the series, so each card leads with its date and what that day's news covers.
 */
export function CurrentAffairsMockTestCards({
  cards,
  layout,
  isLoading = false,
  skeletonCount = 4,
}: CurrentAffairsMockTestCardsProps) {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(currentAffairsMeta.istToday()), []);

  return (
    <div className={styles.root}>
      <ul className={`${styles.list} ${styles[layout]}`} aria-busy={isLoading || undefined}>
        {isLoading
          ? Array.from({ length: skeletonCount }, (_, i) => (
              <li key={i} className={styles.item} aria-hidden="true">
                <TestCardSkeleton />
              </li>
            ))
          : cards.map((card) => (
              <li key={card.id} className={styles.item}>
                <TestCard card={card} today={today} />
              </li>
            ))}
      </ul>
    </div>
  );
}

function TestCard({ card, today }: { card: PublicDigestCard; today: string | null }) {
  const [imageFailed, setImageFailed] = useState(false);
  const title = quizCardTitle(card);
  const attempt = quizAttemptPath(card);
  const topics = quizTopics(card);
  const questions = card.quizQuestionCount ?? 0;

  return (
    <article className={styles.card}>
      <div className={styles.thumb}>
        {card.thumbnailUrl && !imageFailed ? (
          <img src={card.thumbnailUrl} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
        ) : (
          <ClipboardList size={32} strokeWidth={1.75} aria-hidden="true" />
        )}
      </div>

      <div className={styles.cardBody}>
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>
            <Link to={attempt} className={styles.cardLink} aria-label={title}>
              {quizCardPeriod(card)}
            </Link>
          </h3>
          <span className={styles.day}>{quizDayLabel(card, today)}</span>
        </div>

        {topics && <p className={styles.topics}>{topics}</p>}

        <div className={styles.footer}>
          <span className={styles.meta}>
            {questions > 0 && (
              <span>
                {questions} {questions === 1 ? "question" : "questions"}
              </span>
            )}
            <span className={styles.free}>Free</span>
          </span>
          <span className={styles.actions}>
            <Link to={attempt} className={`${styles.action} ${styles.attempt}`} aria-label={`Attempt test: ${title}`}>
              Attempt test
            </Link>
            <Link
              to={quizReadPath(card)}
              className={`${styles.action} ${styles.read}`}
              aria-label={`Read the stories: ${quizCardPeriod(card)}`}
            >
              <BookOpen size={14} aria-hidden="true" />
              Read
            </Link>
          </span>
        </div>
      </div>
    </article>
  );
}

function TestCardSkeleton() {
  return (
    <div className={styles.card}>
      <Skeleton className={styles.skeletonThumb} />
      <div className={styles.cardBody}>
        <Skeleton className={styles.skeletonTitle} />
        <Skeleton className={styles.skeletonTopics} />
        <Skeleton className={styles.skeletonFooter} />
      </div>
    </div>
  );
}