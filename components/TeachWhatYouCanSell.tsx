import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import styles from "./TeachWhatYouCanSell.module.css";

/*
 * Each card leads with a generated ink-and-peach doodle (1024x1024 on white),
 * drawn to match the illustrations in TeachingReasons. Decorative: the H3 next
 * to it already names the product, so alt is empty.
 */
const PRODUCTS = [
  {
    art: "https://cdn.testkart.in/marketing/site/sell-mock-tests-b569923c.webp",
    title: "Mock tests and test series",
    body: "Build timed tests section by section. Students see their score and the correct answers as soon as they submit. This works well for exam-focused series where aspirants want a lot of practice papers.",
    linkLabel: "Create and sell mock tests",
    href: "/sell/mock-test",
  },
  {
    art: "https://cdn.testkart.in/marketing/site/sell-live-tests-b6773ac4.webp",
    title: "Live tests",
    body: "Pick a date and time and let every student sit the test together. Results appear on a live leaderboard, so students get a feel for real exam pressure and a rank to work towards.",
    linkLabel: "Host a live mock test",
    href: "/sell/host-live-exam",
  },
  {
    art: "https://cdn.testkart.in/marketing/site/sell-notes-d932c133.webp",
    title: "Notes, PDFs and eBooks",
    body: "Upload the notes, PDFs and eBooks you already have. Students buy them and read them inside Testkart.",
    linkLabel: "Sell study notes and PDFs",
    href: "/sell/study-notes-pdfs",
  },
  {
    art: "https://cdn.testkart.in/marketing/site/sell-video-courses-8738c276.webp",
    title: "Video courses",
    body: "Arrange lessons into sections, attach PDFs next to each lesson, and sell the whole course as one item.",
    linkLabel: "Create and sell online courses",
    href: "/sell/courses",
  },
  {
    art: "https://cdn.testkart.in/marketing/site/sell-bundles-df181f4c.webp",
    title: "Bundles",
    body: "Put tests, notes and a course together in one pack at one price. Bundles suit students who want everything for one exam in a single purchase.",
    linkLabel: "Sell course bundles",
    href: "/sell/bundles",
  },
];

/** /teach: the five things a teacher can sell, each card linking to its product page. */
export const TeachWhatYouCanSell = () => (
  <section className={styles.section} aria-labelledby="what-you-can-sell">
    <h2 id="what-you-can-sell" className={styles.title}>
      What you can sell on Testkart
    </h2>
    <ul className={styles.grid}>
      {PRODUCTS.map((product) => (
        <li key={product.href} className={styles.card}>
          <img
            src={product.art}
            alt=""
            width={1024}
            height={1024}
            loading="lazy"
            decoding="async"
            className={styles.art}
          />
          <h3 className={styles.cardTitle}>{product.title}</h3>
          <p className={styles.cardBody}>{product.body}</p>
          <Link to={product.href} className={styles.cardLink}>
            {product.linkLabel}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  </section>
);
