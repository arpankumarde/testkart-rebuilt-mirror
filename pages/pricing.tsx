import { AskTestkartAI } from "../components/AskTestkartAI";
import React from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { SEOHead } from "../components/SEOHead";
import { useSubscriptionPlansQuery } from "../helpers/useTeacherSubscription";
import { YEARLY_CATALOGUE, priceComparisonRows, formatYearlyPrice } from "../helpers/yearlyTeacherCatalogue";
import styles from "./pricing.module.css";

export default function PricingPage() {
  const plans = useSubscriptionPlansQuery();
  return <>
    <SEOHead title="Teacher Pricing: Free, Starter & Business Plans" description="Compare Testkart's Free, Starter and Business teacher plans, annual prices, marketplace fees, storage, and branded website and app features." url="https://testkart.in/pricing"/>
    <main className={styles.page}>
      <header className={styles.hero}><h1>Start Free. Grow to Your Own App.</h1><p>Sell your teaching content on Testkart Marketplace. Compare yearly plans for your next stage of growth.</p></header>
      <div className={styles.cards}>
        {YEARLY_CATALOGUE.map(p => {
          const ready = plans.data?.some(r => r.catalogVersion === 2 && r.name === p.tier);
          return <article key={p.tier} className={`${styles.card} ${p.tier === "Business" ? styles.featured : ""}`}>
            {p.tier === "Business" && <span className={styles.badge}>Most popular</span>}
            <h2>{p.tier}</h2><p>{p.description}</p>
            <div className={styles.price}>{formatYearlyPrice(p.price)}<span>{p.price ? "/year" : " forever"}</span></div>
            <div className={styles.fees}><div><small>Marketplace fee</small><strong>{p.fee}%</strong><small>Keep ₹{100-p.fee}/₹100</small></div><div><small>Website & app fee</small><strong>{p.brandedFee === null ? "—" : `${p.brandedFee}%`}</strong><small>{p.brandedFee === null ? "Not included" : `Keep ₹${100-p.brandedFee}/₹100`}</small></div></div>
            <ul>{p.features.map(f=><li key={f}><Check size={16}/>{f}</li>)}</ul>
            {ready ? <Link className={styles.cta} to={p.tier === "Free" ? "/teacher/signup" : "/teacher/subscription"}>{p.tier === "Free" ? "Start Free" : "Explore " + p.tier}</Link> : <span className={styles.unavailable}>{plans.isPending ? "Loading availability…" : "Coming soon"}</span>}
          </article>;
        })}
      </div>
      <div className={styles.compareBelow}><a className={styles.compareLink} href="#compare-plans">Compare plans</a></div>
      <p className={styles.notice}>Existing paid teachers keep their current subscription terms and receive unlimited product publishing.</p>
      <h2 id="compare-plans">Compare plans</h2><div className={styles.scroll}><table className={styles.matrix}><thead><tr><th scope="col">Feature</th>{YEARLY_CATALOGUE.map(p=><th key={p.tier} scope="col">{p.tier}</th>)}</tr></thead><tbody>{priceComparisonRows.map(r=><tr key={r.label}><th scope="row">{r.label}</th>{YEARLY_CATALOGUE.map(p=><td key={p.tier}>{r.value(p)}</td>)}</tr>)}</tbody></table></div>
    <AskTestkartAI page="/pricing" />
    </main>
  </>;
}
