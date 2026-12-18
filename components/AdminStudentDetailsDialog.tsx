import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogHeader } from "./ConsoleDialog";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { AdminSignupDetails } from "./AdminSignupDetails";
import { getAdminStudentDetail } from "../endpoints/admin/students/detail_GET.schema";
import type { StudentAdminView } from "../endpoints/admin/students/list_GET.schema";
import { formatIstDateTime } from "../helpers/accountStatus";
import { ORDER_PLATFORM_LABELS } from "../helpers/orderAttribution";
import { signInMethodLabel } from "../helpers/signupOrigin";
import styles from "./TeacherProfileDialog.module.css";

const date = (value: Date | null) => (value ? formatIstDateTime(value) : "Not recorded");
const STATUS_LABELS = { active: "Active", suspended: "Suspended", banned: "Banned" } as const;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.fieldValue}>{children}</span>
    </div>
  );
}

function StudentDetails({ student }: { student: StudentAdminView }) {
  const query = useQuery({
    queryKey: ["admin", "student-detail", student.id],
    queryFn: ({ signal }) => getAdminStudentDetail({ studentId: student.id }, { signal }),
    staleTime: 60_000,
  });
  if (query.isPending) return <Skeleton style={{ height: "20rem", width: "100%" }} />;
  if (query.isError) {
    return (
      <section className={styles.section}>
        <p className={styles.emptyNote}>The student's details could not be loaded.</p>
        <Button variant="outline" onClick={() => query.refetch()}>Try again</Button>
      </section>
    );
  }

  const { signup, contact, activity, orders } = query.data;
  const methods = [...new Set(activity.signInMethods.map(signInMethodLabel))];
  const emailState = contact.emailBounced ? "bounced" : contact.emailVerified ? "verified" : "not verified";
  const hasEmail = student.email !== "N/A";
  return (
    <div className={styles.profile}>
      <AdminSignupDetails signup={signup} />

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Contact</h3>
        <div className={styles.fieldGrid}>
          <Field label="Email">{hasEmail ? `${student.email} (${emailState})` : "Not given"}</Field>
          <Field label="Phone">
            {student.mobileNumber
              ? `${student.mobileNumber} (${contact.mobileVerified ? "verified" : "not verified"})`
              : "Not given"}
          </Field>
          <Field label="WhatsApp">{contact.whatsappNumber || "Not given"}</Field>
          <Field label="State">{contact.state || "Not given"}</Field>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Account and activity</h3>
        <div className={styles.fieldGrid}>
          <Field label="Student ID">{student.id}</Field>
          <Field label="Registered">{date(student.createdAt)}</Field>
          <Field label="Last sign-in">{date(activity.lastSignIn)}</Field>
          <Field label="Last active">{date(activity.lastActivity)}</Field>
          <Field label="Ways they have signed in">{methods.length > 0 ? methods.join(", ") : "Not recorded"}</Field>
          <Field label="Google account">{activity.googleConnected ? "Connected" : "Not connected"}</Field>
          <Field label="Tests started">{activity.testsTaken.toLocaleString("en-IN")}</Field>
          <Field label="Last test started">{activity.lastTestAt ? date(activity.lastTestAt) : "None yet"}</Field>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Orders</h3>
        <div className={styles.fieldGrid}>
          <Field label="Paid orders">{orders.paid.toLocaleString("en-IN")}</Field>
          <Field label="Free orders">{orders.free.toLocaleString("en-IN")}</Field>
          <Field label="Total spent">{`₹${orders.totalSpent.toLocaleString("en-IN")}`}</Field>
          <Field label="Last paid order">{orders.lastPaidAt ? date(orders.lastPaidAt) : "None yet"}</Field>
          {orders.lastPlatform && (
            <Field label="Last ordered on">{ORDER_PLATFORM_LABELS[orders.lastPlatform]}</Field>
          )}
        </div>
      </section>
    </div>
  );
}

export function AdminStudentDetailsDialog({ student, onClose }: { student: StudentAdminView | null; onClose: () => void }) {
  return (
    <Dialog open={student !== null} onOpenChange={(open) => !open && onClose()}>
      <ConsoleDialogContent size="lg" aria-describedby={undefined}>
        <ConsoleDialogHeader title={student?.fullName ?? "Student"}>
          {student && (
            <div className={styles.statusBadges}>
              <Badge variant={student.accountStatus === "active" ? "success" : "destructive"}>
                {STATUS_LABELS[student.accountStatus]}
              </Badge>
            </div>
          )}
        </ConsoleDialogHeader>
        {student && (
          <ConsoleDialogBody className={styles.body}>
            <StudentDetails student={student} />
          </ConsoleDialogBody>
        )}
      </ConsoleDialogContent>
    </Dialog>
  );
}