import React from "react";
import { PenLine, Rocket, Wallet } from "lucide-react";
import { SellLandingHeading } from "./SellLandingHeading";
import styles from "./SellLandingSteps.module.css";

const STEPS = [
  {
    number: "01",
    icon: PenLine,
    tone: styles.lavender,
    title: "Create a free profile",
    text: "Add your teaching experience and the exams you teach.",
  },
  {
    number: "02",
    icon: Rocket,
    tone: styles.peach,
    title: "List your first product",
    text: "Upload notes, build a test or add lessons. Set a price and submit for review.",
  },
  {
    number: "03",
    icon: Wallet,
    tone: styles.mint,
    title: "Reach students",
    text: "Once approved, your product appears in the marketplace. Share its link and track sales.",
  },
];

export const SellLandingSteps = () => (
  <section className={styles.section} aria-labelledby="sell-steps-title">
    <div className={styles.container}>
      <SellLandingHeading
        id="sell-steps-title"
        title="How to start selling"
      />

      <ol className={styles.steps}>
        {STEPS.map(({ number, icon: Icon, tone, title, text }) => (
          <li key={number} className={styles.step}>
            <div className={styles.marker}>
              <span className={`${styles.iconTile} ${tone}`} aria-hidden="true">
                <Icon size={26} />
              </span>
              <span className={styles.number}>{number}</span>
            </div>
            <h3 className={styles.title}>{title}</h3>
            <p className={styles.text}>{text}</p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);
