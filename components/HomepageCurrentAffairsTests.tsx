import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { currentAffairsMockTestsPath, quizCatalogueFilters } from "../helpers/currentAffairsMockTests";
import { useCurrentAffairsList } from "../helpers/useCurrentAffairsPublic";
import { CurrentAffairsMockTestCards } from "./CurrentAffairsMockTestCards";
import styles from "./HomepageCurrentAffairsTests.module.css";

const CARDS = 4;

/**
 * The homepage's daily current affairs tests: the newest four on an ivory panel. Prefetched in
 * pages/_index.prefetch.ts under the same query key.
 */
export function HomepageCurrentAffairsTests() {
  const { data, isPending } = useCurrentAffairsList(quizCatalogueFilters(), true);
  const cards = data?.rows.slice(0, CARDS) ?? [];
  if (!isPending && cards.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="homepage-current-affairs-tests">
      <div className={styles.block}>
        <span className={styles.blobMint} aria-hidden="true" />
        <span className={styles.blobLavender} aria-hidden="true" />

        <header className={styles.header}>
          <div className={styles.headerCopy}>
            <h2 id="homepage-current-affairs-tests" className={styles.title}>
              Daily Current Affairs Mock Tests
            </h2>
            <svg className={styles.titleUnderline} viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 6.5C20 2.5 38 8.5 58 5S98 2 118 5.5" />
            </svg>
          </div>
          <Link to={currentAffairsMockTestsPath} className={styles.viewAll} aria-label="View all current affairs mock tests">
            View all
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </header>

        <CurrentAffairsMockTestCards cards={cards} layout="carousel" isLoading={isPending} skeletonCount={CARDS} />
      </div>
    </section>
  );
}