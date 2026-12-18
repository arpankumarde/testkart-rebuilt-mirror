import React from "react";
import { Calculator, ArrowDown } from "lucide-react";
import { SellDemoButton, SellStartLink } from "./SellLandingCta";
import { DEFAULT_TEACHER_PLATFORM_FEE as fee } from "../helpers/teacherPlatformFeeDefault";
import styles from "./SellLandingHero.module.css";

const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN", {maximumFractionDigits:2});
export const SellLandingHero = () => {
  const [price, setPrice] = React.useState("499");
  const [students, setStudents] = React.useState("20");
  const total = Number(price) * Number(students);
  const commission = Math.round(total * fee) / 100;
  const ready = price !== "" && students !== "";
  return (
    <section className={styles.hero} aria-labelledby="sell-hero-title">
      <div className={styles.copy}>
        <span className={styles.tag}>Testkart Marketplace</span>
        <h1 id="sell-hero-title">Sell your courses, mock tests and <span>study notes</span></h1>
        <p>Reach students preparing for exams. You set the price. Testkart lists your work, collects payments and gives students access.</p>
        <div id="sell-hero-actions" className={styles.actions}>
          <SellStartLink>Start selling for free</SellStartLink>
          <SellDemoButton>Book a demo</SellDemoButton>
        </div>
        <a className={styles.jump} href="#free-plan">What’s included for free? <ArrowDown size={15} aria-hidden /></a>
      </div>
      <section className={styles.calculator} aria-labelledby="estimate-title">
        <div className={styles.heading}>
          <span><Calculator size={22} aria-hidden /></span>
          <h2 id="estimate-title">What could you earn?</h2>
        </div>
        <div className={styles.fields}>
          <label>Price per sale (₹)
            <input inputMode="numeric" value={price} maxLength={7} onChange={e=>setPrice(e.target.value.replace(/\D/g,""))} />
          </label>
          <label>Paying students
            <input inputMode="numeric" value={students} maxLength={6} onChange={e=>setStudents(e.target.value.replace(/\D/g,""))} />
          </label>
        </div>
        <dl>
          <div><dt>Total sales</dt><dd>{ready ? rupees(total) : "—"}</dd></div>
          <div><dt>Marketplace fee ({fee}%)</dt><dd>{ready ? "−" + rupees(commission) : "—"}</dd></div>
        </dl>
        <div className={styles.result} aria-live="polite" aria-atomic="true">
          <span>Your estimated share</span>
          <strong>{ready ? rupees(total - commission) : "—"}</strong>
        </div>
        <small>Free plan estimate for one purchase per student, before refunds and other adjustments.</small>
      </section>
    </section>
  );
};
