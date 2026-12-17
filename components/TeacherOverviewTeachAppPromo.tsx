import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import styles from "./TeacherOverviewTeachAppPromo.module.css";

const LIVE_TEACHER_APP_URL = "https://mockverse.teachapp.in/";

type Props = {
  className?: string;
};

/*
 * A cross-sell for TeachApp, Testkart's white-label offering: the same tests,
 * courses and notes a teacher already runs here, but on a website and mobile
 * app under their own name, logo and domain. Styled after teachapp.in's own
 * look (bold marker-highlighted headline, dotted backdrop, dark pill CTA
 * with a peach arrow) rather than the console's usual card, so it
 * reads as its own product, not another Testkart feature. Owner-only (a team
 * manager has no say in going white-label) and always shown: it sits beside
 * the To do list on the Overview and cannot be dismissed.
 */
export const TeacherOverviewTeachAppPromo: React.FC<Props> = ({ className }) => (
  <section className={`${styles.card} ${className ?? ""}`.trim()} aria-labelledby="teachapp-promo-title">
    <span className={styles.dots} aria-hidden="true" />

    <h2 id="teachapp-promo-title" className={styles.title}>
      Your <mark className={styles.markLavender}>brand.</mark> Your <mark className={styles.markPeach}>app.</mark>
    </h2>

    <p className={styles.subtitle}>
      Run your coaching on your own website and app, with your name, logo and domain. Your
      students buy from your own store, under your brand. Your earnings and payouts work just
      as they do on Testkart.
    </p>

    <div className={styles.actions}>
      <Link to="/teacher/subscription?plan=business" className={styles.primaryCta}>
        Get your own app
        <span className={styles.arrowDot} aria-hidden="true">
          <ArrowRight size={13} />
        </span>
      </Link>
      <a href={LIVE_TEACHER_APP_URL} target="_blank" rel="noopener noreferrer" className={styles.secondaryCta}>
        See a live teacher app
      </a>
    </div>
  </section>
);
