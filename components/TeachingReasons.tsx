import styles from "./TeachingReasons.module.css";

const REASONS = [
  {
    title: "Teach your way",
    body: "Create tests, notes and courses your way, and set your own price for each one.",
    image: "https://cdn.testkart.in/marketing/site/teaching-reasons-create-d6dd0116.webp",
  },
  {
    title: "Inspire learners",
    body: "Help aspirants prepare with timed mock tests, instant results and live leaderboards.",
    image: "https://cdn.testkart.in/marketing/site/teaching-reasons-prepare-a45b1b7e.webp",
  },
  {
    title: "Get rewarded",
    body: "Earn on every sale. Earnings collect in your wallet and you withdraw them to your bank.",
    image: "https://cdn.testkart.in/marketing/site/teaching-reasons-earn-12f2664b.webp",
  },
];

/** /teach: three illustrated reasons to teach, centred in columns. */
export const TeachingReasons = () => (
  <section className={styles.section} aria-labelledby="teach-reasons-title">
    <h2 id="teach-reasons-title" className={styles.title}>
      Why teach on Testkart
    </h2>
    <ul className={styles.grid}>
      {REASONS.map((reason) => (
        <li key={reason.title} className={styles.item}>
          <img
            src={reason.image}
            alt=""
            width={1024}
            height={1024}
            loading="lazy"
            decoding="async"
            className={styles.art}
          />
          <h3 className={styles.itemTitle}>{reason.title}</h3>
          <p className={styles.itemBody}>{reason.body}</p>
        </li>
      ))}
    </ul>
  </section>
);