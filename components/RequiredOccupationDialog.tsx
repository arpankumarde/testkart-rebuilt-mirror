import React, { useState } from "react";
import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./Dialog";
import { Input } from "./Input";
import { Button } from "./Button";
import { Spinner } from "./Spinner";
import { useAuth } from "../helpers/useAuth";
import { useSaveOccupationMutation } from "../helpers/useTeacherOccupation";
import {
  OCCUPATION_HINT,
  OCCUPATION_OPTIONS,
  OTHER_OCCUPATION,
  OTHER_OCCUPATION_MAX,
  occupationError,
  occupationValue,
} from "../helpers/teacherOccupation";
import styles from "./RequiredOccupationDialog.module.css";

/**
 * Blocking popup for academy owners who finished onboarding without an
 * occupation (signups from when the quiz did not ask it). It cannot be closed
 * or skipped; saving writes the answer into the session, which unlocks the
 * console on its own. The only way out is to log out.
 */
export const RequiredOccupationDialog: React.FC = () => {
  const { logout } = useAuth();
  const [choice, setChoice] = useState("");
  const [otherText, setOtherText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const saveMutation = useSaveOccupationMutation();
  const isSaving = saveMutation.isPending;

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = occupationError(choice, otherText);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    saveMutation.mutate(occupationValue(choice, otherText), { onError: (err) => setError(err.message) });
  };

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        className={styles.dialogContent}
        hideCloseButton
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>What best describes you right now?</DialogTitle>
          <DialogDescription>{OCCUPATION_HINT} Answer it to open your dashboard.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className={styles.form}>
          <div className={styles.chips} role="radiogroup" aria-label="What you do now">
            {OCCUPATION_OPTIONS.map((option) => {
              const on = choice === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`${styles.chip} ${on ? styles.chipOn : ""}`}
                  disabled={isSaving}
                  onClick={() => {
                    setChoice(option);
                    setError(null);
                  }}
                >
                  {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                  {option}
                </button>
              );
            })}
          </div>

          {choice === OTHER_OCCUPATION && (
            <Input
              value={otherText}
              onChange={(e) => {
                setOtherText(e.target.value);
                setError(null);
              }}
              maxLength={OTHER_OCCUPATION_MAX}
              aria-label="What you do"
              placeholder="For example, home tutor"
              disabled={isSaving}
              autoFocus
            />
          )}

          {error && (
            <p className={styles.errorText} role="alert">
              {error}
            </p>
          )}

          <Button type="submit" disabled={isSaving} className={styles.submitButton}>
            {isSaving ? (
              <span className={styles.loadingText}>
                <Spinner className={styles.spinner} size="sm" />
                Saving...
              </span>
            ) : (
              "Save and Continue"
            )}
          </Button>
        </form>

        <div className={styles.footer}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => logout()}
            disabled={isSaving}
            className={styles.logoutButton}
          >
            Log out
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
