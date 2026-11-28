import React, { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import { Input } from "./Input";
import { Button } from "./Button";
import { Spinner } from "./Spinner";
import { displayNameProblem, isPlaceholderDisplayName } from "../helpers/isPlaceholderDisplayName";
import { postStudentProfileUpdate } from "../endpoints/student/profile/update_POST.schema";
import { postAuthSendEmailOtp } from "../endpoints/auth/send-email-otp_POST.schema";
import { postAuthVerifyEmailOtp } from "../endpoints/auth/verify-email-otp_POST.schema";
import type { User } from "../helpers/User";
import styles from "./LoginNameStep.module.css";

const RESEND_COOLDOWN_SECONDS = 30;
const emailFormat = z.string().email();

/** A student signed in by OTP who still has the generated User_ name finishes sign-in here. */
export const needsLoginNameStep = (user: User) =>
  user.role === "student" && isPlaceholderDisplayName(user.displayName);

interface LoginNameStepProps {
  user: User;
  /** Called once the name is saved (and the optional email verified or skipped). */
  onDone: (user: User) => void;
}

/**
 * The last step of OTP sign-in for a student on a generated `User_<id>` name:
 * full name is required, email is optional and only offered when the account
 * has none. The session cookie already exists, so the name saves through the
 * normal profile endpoint; the caller signs the user in only after onDone, so
 * the login page keeps showing this step until the name is in.
 */
export const LoginNameStep: React.FC<LoginNameStepProps> = ({ user, onDone }) => {
  const askEmail = !user.email;
  const [phase, setPhase] = useState<"details" | "emailCode">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [savedUser, setSavedUser] = useState<User | null>(null);

  const nameId = useId();
  const emailId = useId();
  const codeId = useId();
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (phase === "emailCode") codeRef.current?.focus();
  }, [phase]);

  const sendCode = async (address: string) => {
    await postAuthSendEmailOtp({ email: address });
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const handleDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const problem = displayNameProblem(trimmedName);
    const emailProblem =
      askEmail && trimmedEmail && !emailFormat.safeParse(trimmedEmail).success
        ? "Please enter a valid email address"
        : null;
    setNameError(problem);
    setEmailError(emailProblem);
    setError(null);
    if (problem || emailProblem) return;

    setBusy(true);
    try {
      const updated =
        savedUser && savedUser.displayName === trimmedName
          ? savedUser
          : { ...user, ...(await postStudentProfileUpdate({ displayName: trimmedName })) };
      setSavedUser(updated);
      if (!askEmail || !trimmedEmail) {
        onDone(updated);
        return;
      }
      await sendCode(trimmedEmail);
      setEmail(trimmedEmail);
      setCode("");
      setPhase("emailCode");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !savedUser) return;
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your email");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await postAuthVerifyEmailOtp({ email, otpCode: code });
      onDone({ ...savedUser, email });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code did not work. Please try again.");
      setCode("");
      codeRef.current?.focus();
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setError(null);
    try {
      await sendCode(email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const errorBox = error ? (
    <div className={styles.errorMessage} role="alert">
      {error}
    </div>
  ) : null;

  const spinnerLabel = (label: string) => (
    <span className={styles.loadingText}>
      <Spinner className={styles.spinner} size="sm" />
      {label}
    </span>
  );

  if (phase === "emailCode") {
    return (
      <form onSubmit={handleVerify} className={styles.form} noValidate>
        <div className={styles.header}>
          <h2 className={styles.title}>Confirm your email</h2>
          <p className={styles.subtitle}>
            We sent a 6-digit code to {email}.
            <Button
              type="button"
              variant="link"
              className={styles.inlineLink}
              disabled={busy}
              onClick={() => {
                setPhase("details");
                setError(null);
              }}
            >
              Change
            </Button>
          </p>
        </div>
        <div className={styles.field}>
          <label htmlFor={codeId} className={styles.label}>
            Email code
          </label>
          <Input
            id={codeId}
            ref={codeRef}
            placeholder="••••••"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            enterKeyHint="go"
            maxLength={6}
            disabled={busy}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={styles.codeInput}
          />
        </div>
        {errorBox}
        <div className={styles.resendRow}>
          <Button
            type="button"
            variant="link"
            className={styles.inlineLink}
            disabled={busy || cooldown > 0}
            onClick={handleResend}
          >
            Resend code
          </Button>
          {cooldown > 0 && <span className={styles.timer}>in {cooldown}s</span>}
        </div>
        <Button type="submit" disabled={busy} className={styles.submitButton}>
          {busy ? spinnerLabel("Verifying...") : "Verify and Continue"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          className={styles.skipButton}
          onClick={() => onDone(savedUser ?? user)}
        >
          Skip email for now
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={handleDetails} className={styles.form} noValidate>
      <div className={styles.header}>
        <h2 className={styles.title}>What is your name?</h2>
        <p className={styles.subtitle}>
          It appears on your results, certificates, leaderboards and receipts.
        </p>
      </div>
      <div className={styles.field}>
        <label htmlFor={nameId} className={styles.label}>
          Full name
        </label>
        <Input
          id={nameId}
          placeholder="Enter your full name"
          type="text"
          autoComplete="name"
          autoFocus
          maxLength={80}
          disabled={busy}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (nameError) setNameError(null);
          }}
          aria-invalid={!!nameError}
          aria-describedby={`${nameId}-message`}
          className={nameError ? styles.inputInvalid : undefined}
        />
        <p id={`${nameId}-message`} className={styles.fieldMessage} aria-live="polite">
          {nameError ?? ""}
        </p>
      </div>
      {askEmail && (
        <div className={styles.field}>
          <label htmlFor={emailId} className={styles.label}>
            Email <span className={styles.optional}>(optional)</span>
          </label>
          <Input
            id={emailId}
            placeholder="name@example.com"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={busy}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
            aria-invalid={!!emailError}
            aria-describedby={`${emailId}-message`}
            className={emailError ? styles.inputInvalid : undefined}
          />
          <p id={`${emailId}-message`} className={emailError ? styles.fieldMessage : styles.fieldHint} aria-live="polite">
            {emailError ?? "For receipts and test updates. We will send a code to confirm it."}
          </p>
        </div>
      )}
      {errorBox}
      <Button type="submit" disabled={busy} className={styles.submitButton}>
        {busy ? spinnerLabel("Saving...") : "Continue"}
      </Button>
    </form>
  );
};
