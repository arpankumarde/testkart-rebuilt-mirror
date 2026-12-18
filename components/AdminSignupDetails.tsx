import React from "react";
import { ORDER_PLATFORM_LABELS } from "../helpers/orderAttribution";
import { signInMethodLabel, signupOriginNote, signupSourceLabel, type SignupDetail } from "../helpers/signupOrigin";
import styles from "./TeacherProfileDialog.module.css";

const VIEW_LABELS: Record<string, string> = {
  mock_test: "Test series",
  live_test: "Live test",
  course: "Course",
  digital_product: "Study notes",
  bundle: "Bundle",
  teacher_profile: "Teacher profile",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.fieldValue}>{children}</span>
    </div>
  );
}

/* The sign-up section of the student and teacher details windows. Only the
   source and method always show; the rest appears when it was recorded. */
export function AdminSignupDetails({ signup, heardFrom }: { signup: SignupDetail | null; heardFrom?: string | null }) {
  const note = signup ? signupOriginNote(signup.channel) : null;
  const tags = signup ? [signup.utmSource, signup.utmMedium, signup.utmCampaign].filter(Boolean).join(" / ") : "";
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>Sign-up</h3>
      <div className={styles.fieldGrid}>
        <Field label="Source">{signup ? signupSourceLabel(signup) : "Not recorded"}</Field>
        <Field label="Signed up with">{signup?.method ? signInMethodLabel(signup.method) : "Not recorded"}</Field>
        {signup?.platform && <Field label="Signed up on">{ORDER_PLATFORM_LABELS[signup.platform]}</Field>}
        {signup?.device && <Field label="Device">{signup.device}</Field>}
        {signup?.storeName && <Field label="Teacher website">{signup.storeName}</Field>}
        {signup?.firstView && (
          <Field label="First page viewed">
            {VIEW_LABELS[signup.firstView.kind] ?? signup.firstView.kind}
            {signup.firstView.title ? `: ${signup.firstView.title}` : ""}
          </Field>
        )}
        {signup?.referrerHost && <Field label="Came from">{signup.referrerHost}</Field>}
        {tags && <Field label="Campaign tags">{tags}</Field>}
        {signup?.storedSource && <Field label="Saved source">{signup.storedSource}</Field>}
        {heardFrom && <Field label="Heard about us from">{heardFrom}</Field>}
      </div>
      {note && <p className={styles.emptyNote}>{note}</p>}
    </section>
  );
}