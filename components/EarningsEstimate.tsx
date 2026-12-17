import React from "react";
import { useTeacherPlatformFeeQuery } from "../helpers/useTeacherPlatformFee";
import { estimateTeacherEarnings } from "../helpers/teacherEarningsEstimate";
import { Skeleton } from "./Skeleton";
import styles from "./EarningsEstimate.module.css";

interface EarningsEstimateProps {
  price: number | null | undefined;
  discountPrice?: number | null;
  /** Label for what a sale is, e.g. "sale" or "enrollment". */
  unit?: string;
  className?: string;
  /** Explicitly set only for ordinary standalone educational product forms. */
  ordinaryEducation?: boolean;
}

const inr = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

/** Shows what the teacher keeps from one sale at the entered price, updating as they type. */
export const EarningsEstimate: React.FC<EarningsEstimateProps> = ({
  price,
  discountPrice,
  unit = "sale",
  className,
  ordinaryEducation = false,
}) => {
  const { data, isLoading, isError } = useTeacherPlatformFeeQuery();

  if (isError) return null;

  if (isLoading || !data) {
    return <Skeleton style={{ height: "5.5rem", width: "100%" }} />;
  }

  const fee = (ordinaryEducation ? data.educationAgreement?.applicableMarketplaceRate : null) ?? data.platformFeePercentage;
  const estimate = estimateTeacherEarnings(price, discountPrice, fee);

  if (!estimate) {
    return (
      <div className={`${styles.box} ${className ?? ""}`} aria-live="polite">
        <p className={styles.hint}>
          Enter a price to see what you will earn per {unit}. Your platform fee is {fee}%.
        </p>
      </div>
    );
  }

  return (
    <div className={`${styles.box} ${className ?? ""}`} aria-live="polite">
      <div className={styles.row}>
        <span>Student pays</span>
        <span>{inr(estimate.sellingPrice)}</span>
      </div>
      <div className={styles.row}>
        <span>Platform fee ({fee}%)</span>
        <span>- {inr(estimate.platformFee)}</span>
      </div>
      <div className={`${styles.row} ${styles.total}`}>
        <span>You earn per {unit}</span>
        <strong className={styles.earn}>{inr(estimate.teacherEarnings)}</strong>
      </div>
      <p className={styles.note}>
        Estimate at your current fee. Promo codes applied by students can lower it.
      </p>
    </div>
  );
};
