import React, { useEffect, useId, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Flag, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { Button } from "./Button";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";
import { useAuth } from "../helpers/useAuth";
import { useDarkModeObserver } from "../helpers/useDarkModeObserver";
import { isValidReportPhone } from "../helpers/contentReportTypes";
import { ContentReportError, postContentReport, type InputType } from "../endpoints/content-reports/submit_POST.schema";
import styles from "./ReportReviewButton.module.css";

const REASONS = [
  "Spam or advertising",
  "Abusive or hateful",
  "False or misleading",
  "Shares personal information",
  "Something else",
] as const;
const OTHER: (typeof REASONS)[number] = "Something else";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The endpoint silently drops a report sent within 2.5 seconds of the form opening. */
const MIN_FILL_MS = 2600;
const CAPTCHA_LOAD_TIMEOUT_MS = 25_000;

interface ReportReviewButtonProps {
  reviewId: number;
  reviewerName: string;
  reviewText: string;
  /** The public page the comment belongs to. The report endpoint accepts course, test series and study notes pages. */
  pagePath: string;
}

const ReportReviewForm: React.FC<ReportReviewButtonProps & { onClose: () => void }> = ({
  reviewId,
  reviewerName,
  reviewText,
  pagePath,
  onClose,
}) => {
  const { authState } = useAuth();
  const user = authState.type === "authenticated" ? authState.user : null;
  const isDark = useDarkModeObserver();
  const id = useId();
  const openedAt = useRef(Date.now());
  const clientToken = useRef(crypto.randomUUID());
  const captchaRef = useRef<TurnstileWidgetHandle>(null);

  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.mobileNumber ?? "");
  const [captcha, setCaptcha] = useState<"loading" | "interactive" | "verified" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (captcha !== "loading") return;
    const timer = setTimeout(() => setCaptcha("error"), CAPTCHA_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [captcha]);

  const retryCaptcha = () => {
    setCaptcha("loading");
    captchaRef.current?.reset();
  };

  const report = useMutation({
    mutationFn: async (body: Omit<InputType, "fillMs" | "turnstileToken">) => {
      const wait = openedAt.current + MIN_FILL_MS - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const turnstileToken = await captchaRef.current?.getToken();
      if (!turnstileToken) throw new Error("The security check did not complete. Please try again.");
      return postContentReport({ ...body, turnstileToken, fillMs: Date.now() - openedAt.current });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "We could not submit your report. Please try again.");
      if (err instanceof ContentReportError && err.code === "captcha_unavailable") return;
      retryCaptcha();
    },
  });

  const problem = (): string | null => {
    if (!reason) return "Choose why you are reporting this comment.";
    if (reason === OTHER && !details.trim()) return "Tell us what is wrong with this comment.";
    if (!EMAIL_PATTERN.test(email.trim())) return "Enter a valid email address.";
    if (!isValidReportPhone(phone.trim())) return "Enter a valid phone number.";
    return null;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (report.isPending || captcha !== "verified") return;
    const found = problem();
    setError(found);
    if (found) return;
    report.mutate({
      category: "other",
      description: [`Reported comment (review #${reviewId}): ${reason}`, details.trim()].filter(Boolean).join("\n\n"),
      locationHint: `Student reviews, comment by ${reviewerName}`.slice(0, 500),
      selectedText: reviewText.trim().slice(0, 1000),
      detectedSection: "Student reviews",
      email: email.trim(),
      phone: phone.trim(),
      pageUrl: pagePath,
      pageTitle: document.title.slice(0, 300) || undefined,
      clientToken: clientToken.current,
    });
  };

  if (report.isSuccess) {
    return (
      <div className={styles.success} role="status">
        <CheckCircle2 size={32} className={styles.successIcon} aria-hidden="true" />
        <DialogTitle>Report received</DialogTitle>
        <DialogDescription>Thank you. Our team will review this comment.</DialogDescription>
        <Button onClick={onClose}>Done</Button>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <DialogHeader className={styles.header}>
        <DialogTitle>Report this comment</DialogTitle>
        <DialogDescription>This goes to the Testkart team. The reviewer is not told who sent it.</DialogDescription>
      </DialogHeader>

      <blockquote className={styles.quote}>{reviewText.trim()}</blockquote>

      <fieldset className={styles.reasons}>
        <legend className={styles.label}>What is wrong with it?</legend>
        {REASONS.map((option) => (
          <label key={option} className={styles.reason}>
            <input
              type="radio"
              name={`${id}-reason`}
              checked={reason === option}
              onChange={() => {
                setReason(option);
                setError(null);
              }}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <div className={styles.field}>
        <label htmlFor={`${id}-details`} className={styles.label}>
          Details {reason === OTHER ? "(required)" : "(optional)"}
        </label>
        <Textarea
          id={`${id}-details`}
          className={styles.details}
          rows={2}
          maxLength={2000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
      </div>

      <div className={styles.contact}>
        <div className={styles.field}>
          <label htmlFor={`${id}-email`} className={styles.label}>
            Your email
          </label>
          <Input id={`${id}-email`} type="email" autoComplete="email" maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-phone`} className={styles.label}>
            Your phone
          </label>
          <Input id={`${id}-phone`} type="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>

      <div className={styles.captcha}>
        <TurnstileWidget
          ref={captchaRef}
          appearance="always"
          size="flexible"
          refreshExpired="auto"
          theme={isDark ? "dark" : "light"}
          onVerify={() => setCaptcha("verified")}
          onExpire={() => setCaptcha("loading")}
          onError={() => setCaptcha("error")}
          onBeforeInteractive={() => setCaptcha((state) => (state === "verified" ? state : "interactive"))}
        />
        {captcha === "error" && (
          <Button type="button" variant="outline" size="sm" onClick={retryCaptcha}>
            <RotateCcw size={14} aria-hidden="true" /> Retry security check
          </Button>
        )}
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <DialogFooter className={styles.footer}>
        <Button type="button" variant="secondary" onClick={onClose} disabled={report.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={report.isPending || captcha !== "verified"}>
          {report.isPending ? "Sending..." : "Send report"}
        </Button>
      </DialogFooter>
    </form>
  );
};

/** Reports one student comment through the content report endpoint, so it lands in the admin Content reports list. */
export const ReportReviewButton: React.FC<ReportReviewButtonProps> = (props) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-label={`Report the comment by ${props.reviewerName}`}
        onClick={() => setOpen(true)}
      >
        <Flag size={13} aria-hidden="true" /> Report
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={styles.dialog} data-content-report>
          {open && <ReportReviewForm {...props} onClose={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
};