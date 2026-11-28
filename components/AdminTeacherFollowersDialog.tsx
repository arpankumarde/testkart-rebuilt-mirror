import React, { useEffect, useState } from "react";
import { AlertCircle, RotateCcw, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./Dialog";
import { Button } from "./Button";
import { Input } from "./Input";
import { Skeleton } from "./Skeleton";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import {
  useAdminSetTeacherFollowerCountMutation,
  useAdminTeacherFollowerCountQuery,
} from "../helpers/useAdminTeacherFollowerCount";
import { FOLLOWER_COUNT_OVERRIDE_MAX } from "../endpoints/admin/teachers/follower-count_POST.schema";
import styles from "./AdminTeacherFollowersDialog.module.css";

export type FollowersCountTarget = {
  teacherId: number;
  teacherName: string;
};

interface AdminTeacherFollowersDialogProps {
  target: FollowersCountTarget | null;
  onClose: () => void;
}

const formatCount = (value: number) => value.toLocaleString("en-IN");

function validate(raw: string): { value: number | null; error: string | null } {
  const trimmed = raw.trim();
  if (trimmed === "") return { value: null, error: "Enter the number of followers to show." };
  if (!/^\d+$/.test(trimmed)) return { value: null, error: "Enter a whole number of 0 or more." };
  const value = Number(trimmed);
  if (value > FOLLOWER_COUNT_OVERRIDE_MAX) {
    return { value: null, error: `The count cannot be more than ${formatCount(FOLLOWER_COUNT_OVERRIDE_MAX)}.` };
  }
  return { value, error: null };
}

/**
 * Lets an admin choose the follower count a teacher's public pages show.
 * Saving or resetting changes only teachers.followers_count_override, never the follow records.
 */
export const AdminTeacherFollowersDialog: React.FC<AdminTeacherFollowersDialogProps> = ({ target, onClose }) => {
  const teacherId = target?.teacherId ?? null;
  const { data, isLoading, isError, error, refetch } = useAdminTeacherFollowerCountQuery(teacherId);
  const mutation = useAdminSetTeacherFollowerCountMutation();
  const [draft, setDraft] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setTouched(false);
    setDraft(data && data.teacherId === teacherId && data.override !== null ? String(data.override) : "");
  }, [teacherId, data?.teacherId, data?.override]);

  const loaded = !!data && data.teacherId === teacherId;
  const hasOverride = loaded && data.override !== null;
  const { value, error: inputError } = validate(draft);
  const unchanged = loaded && value !== null && value === data.override;
  const canSave = loaded && value !== null && !unchanged && !mutation.isPending;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!target || !canSave || value === null) return;
    mutation.mutate({ teacherId: target.teacherId, override: value }, { onSuccess: onClose });
  };

  const handleReset = () => {
    if (!target || !hasOverride || mutation.isPending) return;
    mutation.mutate({ teacherId: target.teacherId, override: null }, { onSuccess: onClose });
  };

  const renderBody = () => {
    if (isError) {
      return (
        <div className={styles.error} role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{parseErrorMessage(error) || "Could not load the follower count."}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      );
    }

    return (
      <dl className={styles.stats}>
        <div className={styles.stat}>
          <dt>Actual followers</dt>
          <dd>{loaded ? formatCount(data.actual) : <Skeleton className={styles.statSkeleton} />}</dd>
          <span className={styles.statNote}>Students following now</span>
        </div>
        <div className={`${styles.stat} ${hasOverride ? styles.statOverride : ""}`}>
          <dt>Shown on the website</dt>
          <dd>{loaded ? formatCount(data.effective) : <Skeleton className={styles.statSkeleton} />}</dd>
          {loaded && (
            <span className={hasOverride ? styles.overrideLabel : styles.statNote}>
              {hasOverride ? "Manual override active" : "Uses the actual count"}
            </span>
          )}
        </div>
      </dl>
    );
  };

  const showInputError = touched && draft.trim() !== "" && inputError;

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <div className={styles.header}>
            <span className={styles.icon} aria-hidden="true">
              <Users size={20} />
            </span>
            <div className={styles.headings}>
              <DialogTitle className={styles.title}>Edit followers count</DialogTitle>
              <DialogDescription className={styles.description}>
                {target?.teacherName}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {renderBody()}

          <div className={styles.field}>
            <label className={styles.label} htmlFor="followers-count-override">
              Followers to show
            </label>
            <Input
              id="followers-count-override"
              type="number"
              inputMode="numeric"
              min={0}
              max={FOLLOWER_COUNT_OVERRIDE_MAX}
              step={1}
              placeholder={loaded ? `Actual: ${formatCount(data.actual)}` : ""}
              value={draft}
              disabled={!loaded || mutation.isPending}
              aria-invalid={showInputError ? true : undefined}
              aria-describedby="followers-count-override-help"
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => setTouched(true)}
            />
            <p
              id="followers-count-override-help"
              className={showInputError ? styles.fieldError : styles.help}
            >
              {showInputError
                ? inputError
                : "Shown on the profile, educator cards and exam pages. Real follows and unfollows are not changed."}
            </p>
          </div>

          <DialogFooter className={styles.footer}>
            <Button
              type="button"
              variant="outline"
              className={styles.reset}
              onClick={handleReset}
              disabled={!hasOverride || mutation.isPending}
            >
              <RotateCcw size={16} /> Reset to default
            </Button>
            <div className={styles.footerActions}>
              <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={!canSave}>
                {mutation.isPending ? "Saving..." : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};