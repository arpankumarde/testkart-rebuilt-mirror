import React from "react";
import styles from "./SponsorCostBreakdown.module.css";

interface SponsorCostBreakdownProps {
  testPrice: number;
  discountPrice?: number | null;
  commissionAmount: number;
  platformFeePercentage: number;
}

/** Student pays nothing; teacher pays their platform fee. */
export const SponsorCostBreakdown: React.FC<SponsorCostBreakdownProps> = ({
  testPrice,
  discountPrice,
  commissionAmount,
  platformFeePercentage,
}) => {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const hasDiscount =
    discountPrice !== null &&
    discountPrice !== undefined &&
    discountPrice < testPrice;

  return (
    <div className={styles.costBreakdown}>
      <div className={styles.costRow}>
        <span>Item Price</span>
        {hasDiscount ? (
          <span className={styles.priceWithDiscount}>
            <span className={styles.originalPrice}>
              {formatCurrency(testPrice)}
            </span>
            <span>{formatCurrency(discountPrice!)}</span>
          </span>
        ) : (
          <span>{formatCurrency(testPrice)}</span>
        )}
      </div>
      <div className={styles.costRow}><span>Student pays</span><span>{formatCurrency(0)}</span></div>
      <div className={`${styles.costRow} ${styles.totalRow}`}>
        <span>Platform fee ({platformFeePercentage}%) — you pay</span>
        <strong>{formatCurrency(commissionAmount)}</strong>
      </div>
    </div>
  );
};

