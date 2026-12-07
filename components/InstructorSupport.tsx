import { Link } from "react-router-dom";
import styles from "./InstructorSupport.module.css";

const ART_LEFT = "https://cdn.testkart.in/marketing/site/instructor-support-left-9d936691.webp";
const ART_RIGHT = "https://cdn.testkart.in/marketing/site/instructor-support-right-ac4ae3ac.webp";

/** /teach: centred support message between two illustrations that run to the page edges. */
export const InstructorSupport = () => (
  <section className={styles.section} aria-labelledby="teach-support-title">
    <img src={ART_LEFT} alt="Testkart instructor support team helping a teacher" width={768} height={1024} loading="lazy" decoding="async" className={`${styles.art} ${styles.artLeft}`} />
    <div className={styles.copy}>
      <h2 id="teach-support-title" className={styles.title}>
        You won’t have to do it alone
      </h2>
      <p className={styles.text}>
        Our{" "}
        <Link to="/contact" className={styles.inlineLink}>
          instructor support team
        </Link>{" "}
        is here to help you create better learning experiences. Access{" "}
        <Link to="/help" className={styles.inlineLink}>
          helpful resources
        </Link>
        ,{" "}
        <Link to="/demo" className={styles.inlineLink}>
          video tutorials
        </Link>
        , and a growing community of educators along the way.
      </p>
      <Link to="/help" className={styles.more}>
        Need more details before you start? Learn more.
      </Link>
    </div>
    <img src={ART_RIGHT} alt="" width={768} height={1024} loading="lazy" decoding="async" className={`${styles.art} ${styles.artRight}`} />
  </section>
);