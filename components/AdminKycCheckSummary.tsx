import { Badge } from "./Badge";
import type { KycCheckSummary, TeacherKycCheckSummary } from "../helpers/verifyTeacherKyc";
import styles from "./AdminKycCheckSummary.module.css";

type Props = TeacherKycCheckSummary & { className?: string };

function status(check: KycCheckSummary | null): {
  label: string;
  variant: "success" | "destructive" | "warning" | "outline";
} {
  switch (check?.outcome) {
    case "passed": return { label: "Passed", variant: "success" };
    case "invalid": return { label: "Invalid", variant: "destructive" };
    case "needs_review": return { label: "Needs review", variant: "warning" };
    case "unavailable":
    case "started": return { label: "Could not check", variant: "outline" };
    default: return { label: "Not checked", variant: "outline" };
  }
}

function matchDescription(check: KycCheckSummary): string | null {
  const match = check.nameMatchResult
    ?.toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const score = check.nameMatchScore == null
    ? null
    : `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(check.nameMatchScore)}%`;
  if (match && score) return `${match} · ${score}`;
  return match ?? (score ? `Name match score: ${score}` : null);
}

function CheckRow({ label, check }: { label: string; check: KycCheckSummary | null }) {
  const currentStatus = status(check);
  const match = check ? matchDescription(check) : null;

  return (
    <div className={styles.row}>
      <div className={styles.rowHeading}>
        <span className={styles.label}>{label}</span>
        <Badge variant={currentStatus.variant} className={styles.badge}>
          {currentStatus.label}
        </Badge>
      </div>
      {check?.registeredName && (
        <p className={styles.detail}>
          <span className={styles.detailLabel}>Name on record</span>
          <span>{check.registeredName}</span>
        </p>
      )}
      {match && (
        <p className={styles.detail}>
          <span className={styles.detailLabel}>Name match</span>
          <span>{match}</span>
        </p>
      )}
      {check?.outcome !== "passed" && check?.providerStatusCode && (
        <p className={styles.detail}>
          <span className={styles.detailLabel}>Provider code</span>
          <span className={styles.code}>{check.providerStatusCode}</span>
        </p>
      )}
    </div>
  );
}

export function AdminKycCheckSummary({ pan, bank, className }: Props) {
  return (
    <section className={`${styles.dialogBlock} ${className ?? ""}`} aria-labelledby="automatic-checks-title">
      <h3 id="automatic-checks-title" className={styles.dialogBlockTitle}>Automatic checks</h3>
      <div className={styles.rows}>
        <CheckRow label="PAN" check={pan} />
        <CheckRow label="Bank account" check={bank} />
      </div>
    </section>
  );
}