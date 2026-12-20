import React, { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./Dialog";
import { MobileOTPLoginForm } from "./MobileOTPLoginForm";
import { EmailOTPLoginForm } from "./EmailOTPLoginForm";
import { CheckoutSignInContext, type CheckoutSignIn } from "../helpers/useCheckoutSignIn";
import { isCheckoutSignInActive, setCheckoutSignInActive } from "../helpers/checkoutSignInState";
import type { User } from "../helpers/User";
import styles from "./CheckoutSignIn.module.css";

/** Supplies useCheckoutSignIn: the OTP popup a signed-out visitor gets on the way to payment. */
export const CheckoutSignInProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const resolveRef = useRef<((user: User | null) => void) | null>(null);

  const finish = useCallback((user: User | null) => {
    resolveRef.current?.(user);
    resolveRef.current = null;
    setOpen(false);
  }, []);

  // Leaving the page (the phone's back button) drops the checkout that was waiting.
  useEffect(() => () => finish(null), [pathname, finish]);

  const signIn = useCallback<CheckoutSignIn>(async (then) => {
    if (isCheckoutSignInActive()) return;
    setCheckoutSignInActive(true);
    try {
      const user = await new Promise<User | null>((resolve) => {
        resolveRef.current = resolve;
        setOpen(true);
      });
      if (!user) return;
      if (user.role !== "student") {
        toast.error("You signed in to a teacher account, and teachers can't buy. Use a student account to pay.");
        return;
      }
      await then(user);
    } finally {
      setCheckoutSignInActive(false);
    }
  }, []);

  return (
    <CheckoutSignInContext.Provider value={signIn}>
      {children}
      {open && <CheckoutSignInDialog onSignedIn={finish} onCancel={() => finish(null)} />}
    </CheckoutSignInContext.Provider>
  );
};

const METHODS = [
  { id: "mobile", label: "Mobile number" },
  { id: "email", label: "Email" },
] as const;

export const CheckoutSignInDialog: React.FC<{ onSignedIn: (user: User) => void; onCancel: () => void }> = ({
  onSignedIn,
  onCancel,
}) => {
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("mobile");
  const Form = method === "mobile" ? MobileOTPLoginForm : EmailOTPLoginForm;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent className={styles.dialogContent}>
        <DialogHeader>
          <DialogTitle>Verify to continue to payment</DialogTitle>
          <DialogDescription>
            Enter your mobile number or email. Your purchase is added to this account, and a new one is made if you don't have it yet.
          </DialogDescription>
        </DialogHeader>
        <div className={styles.toggle} role="group" aria-label="Verify with">
          {METHODS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`${styles.toggleButton} ${method === id ? styles.toggleButtonActive : ""}`}
              aria-pressed={method === id}
              onClick={() => setMethod(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <Form onSignedIn={onSignedIn} submitLabel="Verify and continue" />
      </DialogContent>
    </Dialog>
  );
};