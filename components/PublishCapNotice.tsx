import React from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { Button } from "./Button";
import type { PublishCap } from "../helpers/usePublishCap";
import styles from "./PublishCapNotice.module.css";

/** Shown beside a disabled submit button when the teacher is at their publish cap. */
export const PublishCapNotice: React.FC<{ cap: PublishCap; className?: string }> = ({ cap, className }) => {
  if (!cap.reached || !cap.message) return null;
  return (
    <div className={`${styles.notice} ${className ?? ""}`} role="status">
      <Lock size={16} aria-hidden="true" className={styles.icon} />
      <div className={styles.body}>
        <p className={styles.title}>Publish limit reached</p>
        <p className={styles.text}>{cap.message}</p>
      </div>
      {cap.canUpgrade && (
        <Button asChild size="sm" className={styles.action}>
          <Link to="/teacher/subscription">Upgrade plan</Link>
        </Button>
      )}
    </div>
  );
};