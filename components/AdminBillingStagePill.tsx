import React from "react";
import type { BillingStageInfo } from "../helpers/subscriptionBillingStage";
import styles from "./AdminBillingStagePill.module.css";

export const BillingStagePill: React.FC<{ info: BillingStageInfo; className?: string }> = ({ info, className }) => (
  <span className={`${styles.pill} ${styles[info.tone]} ${className ?? ""}`}>{info.label}</span>
);
