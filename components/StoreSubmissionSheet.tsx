import React from "react";
import { DetailSection, detailSheetClasses, type DetailRow } from "./AdminTransactionDetailSheet";
import { OrderPlatformBadge } from "./OrderPlatformBadge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./Sheet";
import type { StoreSubmission, SubmissionKind } from "../endpoints/admin/store-submissions/list_GET.schema";
import { storeHost } from "../helpers/storeRules";
import { submissionSourceLabel } from "../helpers/submissionSourceLabel";
import { browserLabel, deviceLabel, formatDateTime, formatInr, NOT_CAPTURED_LABEL, osLabel } from "../helpers/transactionDisplay";

export const SUBMISSION_KIND_LABELS: Record<SubmissionKind, string> = {
  form: "Form response",
  event: "Event registration",
  message: "Contact message",
};

const row = (label: string, value: string | null | undefined, fallback: string, mono = false): DetailRow => [
  label,
  value || fallback,
  { muted: !value, mono: mono && !!value },
];

const paymentLabel = ({ amount, paymentStatus }: StoreSubmission) =>
  amount > 0 ? `${formatInr(amount)}, ${paymentStatus ?? "not started"}` : "Free";

/** Everything recorded about one store submission: who sent it, where they came from and on what device. */
export const StoreSubmissionSheet: React.FC<{
  submission: StoreSubmission | null;
  onOpenChange: (open: boolean) => void;
}> = ({ submission, onOpenChange }) => {
  const client = submission?.client ?? null;
  return (
    <Sheet open={!!submission} onOpenChange={onOpenChange}>
      <SheetContent side="right" className={detailSheetClasses.sheet}>
        {submission && (
          <>
            <SheetHeader className={detailSheetClasses.header}>
              <SheetTitle>{submission.name || "No name given"}</SheetTitle>
              <SheetDescription>
                {SUBMISSION_KIND_LABELS[submission.kind]}, {formatDateTime(submission.createdAt)}
              </SheetDescription>
            </SheetHeader>
            <div className={detailSheetClasses.body}>
              <DetailSection
                title="Submission"
                rows={[
                  row("Website", submission.store && `${submission.store.name} (${storeHost(submission.store.handle)})`, "No website"),
                  ...(submission.kind === "message"
                    ? []
                    : [
                        row(submission.kind === "form" ? "Form" : "Event", submission.title, "Not recorded"),
                        ["Fee", paymentLabel(submission)] as DetailRow,
                      ]),
                  ...(submission.orderId ? [["Order", `#${submission.orderId}`] as DetailRow] : []),
                  row("Email", submission.email, "Not given"),
                  row("Mobile", submission.phone, "Not given"),
                ]}
              />
              <DetailSection
                title="Source"
                rows={[
                  row("Came from", submissionSourceLabel(submission), "Not recorded"),
                  row("Campaign", submission.utmCampaign, "None"),
                  row("UTM source", submission.utmSource, "None"),
                  row("UTM medium", submission.utmMedium, "None"),
                  row("Referring site", submission.referrerHost, "None"),
                  row("Landing page", submission.landingPath, "Not recorded"),
                ]}
              />
              <DetailSection
                title="Device"
                rows={
                  client
                    ? [
                        ["Platform", <OrderPlatformBadge key="platform" platform={client.platform} />],
                        row("Device", client.platform === "unknown" ? null : deviceLabel(client), NOT_CAPTURED_LABEL),
                        row("Operating system", client.osName && osLabel(client), NOT_CAPTURED_LABEL),
                        row("Browser", client.browserName && browserLabel(client), NOT_CAPTURED_LABEL),
                        row("Screen", client.screen, NOT_CAPTURED_LABEL),
                        row("IP address", client.ip, "Not recorded"),
                        row("User agent", client.userAgent, "Not recorded", true),
                      ]
                    : [row("Device", null, "Not recorded for this submission")]
                }
              />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};