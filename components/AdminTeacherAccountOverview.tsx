import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { getTeacherAccountOverview } from "../endpoints/admin/teachers/account-overview_GET.schema";
import { STORAGE_GB_BYTES } from "../helpers/assetStorageUsage";
import { formatIstDateTime } from "../helpers/accountStatus";
import { istCalendarDate } from "../helpers/educationAgreementExpiry";
import { AdminEducationFeeAgreementDialog } from "./AdminEducationFeeAgreementDialog";
import { AdminSignupDetails } from "./AdminSignupDetails";
import type { TeacherAdminView } from "../endpoints/admin/teachers/list_GET.schema";
import styles from "./TeacherProfileDialog.module.css";

const date = (v: Date | null) => v ? formatIstDateTime(v) : "Not recorded";
const gb = (v: number) => (v / STORAGE_GB_BYTES).toLocaleString("en-IN", { maximumFractionDigits: 2 }) + " GB";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className={styles.field}><span className={styles.fieldLabel}>{label}</span><span className={styles.fieldValue}>{children}</span></div>;
}
export function AdminTeacherAccountOverview({ teacher }: { teacher: TeacherAdminView }) {
  const [editing, setEditing] = React.useState(false);
  const query = useQuery({ queryKey: ["admin", "teacher-account-overview", teacher.id],
    queryFn: ({ signal }) => getTeacherAccountOverview({ teacherId: teacher.id }, { signal }), staleTime: 60_000 });
  if (query.isPending) return <Skeleton style={{ height: "15rem", width: "100%" }} />;
  if (query.isError) return <section className={styles.section}><p>Account overview could not be loaded.</p><Button variant="outline" onClick={() => query.refetch()}>Try again</Button></section>;
  const { plan, rates, educationAgreement, lastRecordedSignIn, lastRecordedActivity, storage, billingVisible, billingVerification, signup } = query.data;
  return <div className={styles.profile}>
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>Subscription and recorded rates</h3>
      <div className={styles.fieldGrid}>
        <Field label="Current plan">{plan.name} {plan.catalogVersion === 1 && <Badge variant="outline">Legacy</Badge>}</Field>
        <Field label="Billing cycle">{plan.billingCycle || "—"}</Field>
        <Field label="Plan started">{date(plan.startDate)}</Field>
        <Field label="Plan ends">{date(plan.endDate)}</Field>
        {rates && <>
          <Field label="Standard marketplace fee">{rates.standard}%</Field>
          <Field label="Education marketplace fee">{educationAgreement?.applicableMarketplaceRate ?? rates.effective}%{educationAgreement?.applicableMarketplaceRate != null ? " · Custom agreement" : ""}</Field>
          <Field label="Base marketplace fee">{rates.effective}% · {rates.source}</Field>
          <Field label="Website & app catalogue fee">{rates.brandedCatalogueRate === null ? "Not recorded for this plan" : rates.brandedCatalogueRate + "%"}</Field>
          {educationAgreement && <>
            <Field label="Agreement status">{educationAgreement.status === "active" ? "Active" : "Expired"}</Field>
            <Field label="Agreement starts">{date(educationAgreement.createdAt)}</Field>
            <Field label="Agreement ends">{educationAgreement.expiryMode === "date" && educationAgreement.expiresAt ? "Through " + istCalendarDate(new Date(educationAgreement.expiresAt.getTime() - 1)) : educationAgreement.expiresAt ? date(educationAgreement.expiresAt) : "No expiry"}</Field>
            <Field label="Website & app agreed fee (reference)">{educationAgreement.websiteAppRate == null ? "Not specified" : educationAgreement.websiteAppRate + "%"}</Field>
            <Field label="Branded website approval">{educationAgreement.websiteApproved ? educationAgreement.status === "active" ? "Approved" : "Expired" : "No custom approval"}</Field>
            <Field label="Branded mobile app approval">{educationAgreement.appApproved ? educationAgreement.status === "active" ? "Approved" : "Expired" : "No custom approval"}</Field>
          </>}
        </>}
      </div>
      {!rates && <p className={styles.emptyNote}>Subscription fee details require subscription-module access.</p>}
      {rates && <>
        <p className={styles.emptyNote}>Custom marketplace rates apply to eligible new educational orders, excluding competition-related payments. Branded approvals and rates are recorded separately; they do not activate a storefront.</p>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit agreement</Button>
        <AdminEducationFeeAgreementDialog open={editing} onOpenChange={setEditing} teacher={{ id: teacher.id, name: teacher.academyName || teacher.fullName, recordedMarketplace: rates.effective, rateSource: rates.source }} />
      </>}
    </section>
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>Account and activity</h3>
      <div className={styles.fieldGrid}>
        <Field label="Teacher ID">{teacher.id}</Field>
        <Field label="Joined">{date(teacher.createdAt)}</Field>
        <Field label="Account status">{teacher.accountStatus}</Field>
        <Field label="Teacher verified">{teacher.isVerified ? "Yes" : "No"}</Field>
        <Field label="Last recorded sign-in">{date(lastRecordedSignIn)}</Field>
        <Field label="Last recorded session activity">{date(lastRecordedActivity)}</Field>
        {billingVisible && <Field label="Billing verification">{billingVerification?.replaceAll("_", " ") ?? "Not submitted"}</Field>}
      </div>
      <p className={styles.emptyNote}>Activity is based on retained teacher sessions, not impersonation or AI connections. Older sign-ins may not be available.</p>
    </section>
    <AdminSignupDetails signup={signup} heardFrom={teacher.discoverySource} />
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>Published content and storage</h3>
      <div className={styles.fieldGrid}>
        <Field label="Test series">{teacher.testsCount}</Field>
        <Field label="Courses">{teacher.coursesCount}</Field>
        <Field label="Study notes">{teacher.productsCount}</Field>
        <Field label="Bundles">{teacher.bundlesCount}</Field>
        <Field label="Recorded storage">{gb(storage.trackedBytes)}</Field>
        <Field label="Plan allowance">{storage.limitBytes === null ? "No recorded cap" : gb(storage.limitBytes)}</Field>
        <Field label="Library files">{storage.fileCount}</Field>
      </div>
      <p className={styles.emptyNote}>Recorded storage may omit unsynced files or sizes not yet measured.</p>
    </section>
  </div>;
}