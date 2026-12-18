import React from "react";
import { SellStartLink } from "./SellLandingCta";
import styles from "./SellLandingFinalCta.module.css";

export const SellLandingFinalCta = () => (
  <section className={styles.section} aria-labelledby="sell-final-title">
    <div className={styles.panel}>
      <span className={styles.accent} aria-hidden="true" />
      <h2 id="sell-final-title" className={styles.title}>
        Ready to list your first product?
      </h2>
      <p className={styles.text}>
        Create a teacher account and start with a test, a course or a PDF.
      </p>
      <SellStartLink>Start selling for free</SellStartLink>
    </div>
  </section>
);
