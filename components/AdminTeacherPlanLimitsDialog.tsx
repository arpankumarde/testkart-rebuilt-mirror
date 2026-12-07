import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "./Dialog";
import { Button } from "./Button";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Skeleton } from "./Skeleton";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "./Select";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import { useAdminSetTeacherPlanLimitsMutation, useAdminTeacherPlanLimitsQuery } from "../helpers/useAdminTeacherPlanLimits";
import { PUBLISH_KINDS, PUBLISH_KIND_NOUNS, type LimitOverrides, type PlanLimits, type PublishKind } from "../helpers/planLimits";
import type { OutputType as LimitsData } from "../endpoints/admin/teachers/plan-limits_GET.schema";
import styles from "./AdminTeacherPlanLimitsDialog.module.css";

export type PlanLimitsTarget = { teacherId: number; teacherName: string };

type NumericKey = `publish.${PublishKind}` | "activePromoCodes" | "sponsorshipsPerMonth" | "aiQuestionsPerDay";
type Mode = "plan" | "custom" | "unlimited";
type Draft = Record<NumericKey, { mode: Mode; value: string }> & { expiryPlans: "plan" | "on" | "off"; note: string };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const ROWS: { key: NumericKey; label: string; usedLabel: string }[] = [
  ...PUBLISH_KINDS.map((kind) => ({
    key: `publish.${kind}` as NumericKey,
    label: `Published ${PUBLISH_KIND_NOUNS[kind].many}`,
    usedLabel: "published now",
  })),
  { key: "activePromoCodes", label: "Active promo codes", usedLabel: "active now" },
  { key: "sponsorshipsPerMonth", label: "Sponsorships per month", usedLabel: "this month" },
  { key: "aiQuestionsPerDay", label: "AI questions per day", usedLabel: "today" },
];

function readLimit(limits: PlanLimits, key: NumericKey): number | null {
  if (key.startsWith("publish.")) return limits.publish[key.slice(8) as PublishKind];
  return limits[key as "activePromoCodes" | "sponsorshipsPerMonth" | "aiQuestionsPerDay"];
}

function readOverride(o: LimitOverrides, key: NumericKey): number | null | undefined {
  if (key.startsWith("publish.")) return o.publish?.[key.slice(8) as PublishKind];
  return o[key as "activePromoCodes" | "sponsorshipsPerMonth" | "aiQuestionsPerDay"];
}

function readUsed(data: LimitsData, key: NumericKey): number {
  if (key.startsWith("publish.")) return data.usage.published[key.slice(8) as PublishKind];
  if (key === "activePromoCodes") return data.usage.activePromoCodes;
  if (key === "sponsorshipsPerMonth") return data.usage.sponsorshipsThisMonth;
  return data.usage.aiQuestionsToday;
}

const showLimit = (n: number | null) => (n === null ? "Unlimited" : n.toLocaleString("en-IN"));

function draftFrom(data: LimitsData): Draft {
  const draft = { expiryPlans: "plan", note: data.note ?? "" } as Draft;
  for (const { key } of ROWS) {
    const o = readOverride(data.overrides, key);
    draft[key] = o === undefined ? { mode: "plan", value: "" } : o === null ? { mode: "unlimited", value: "" } : { mode: "custom", value: String(o) };
  }
  draft.expiryPlans = data.overrides.expiryPlans === undefined ? "plan" : data.overrides.expiryPlans ? "on" : "off";
  return draft;
}

/** Builds the overrides to save, or an error message for the first bad number. */
function overridesFrom(draft: Draft): { overrides: LimitOverrides; error: string | null } {
  const overrides: LimitOverrides = {};
  for (const { key, label } of ROWS) {
    const { mode, value } = draft[key];
    if (mode === "plan") continue;
    let v: number | null = null;
    if (mode === "custom") {
      if (!/^\d+$/.test(value.trim())) return { overrides, error: `${label}: enter a whole number of 0 or more.` };
      v = Number(value.trim());
      if (v > 1_000_000) return { overrides, error: `${label}: the number is too large.` };
    }
    if (key.startsWith("publish.")) {
      overrides.publish = { ...(overrides.publish ?? {}), [key.slice(8)]: v };
    } else {
      overrides[key as "activePromoCodes" | "sponsorshipsPerMonth" | "aiQuestionsPerDay"] = v;
    }
  }
  if (draft.expiryPlans !== "plan") overrides.expiryPlans = draft.expiryPlans === "on";
  return { overrides, error: null };
}

/**
 * Lets an admin set any teacher's limits by hand, whatever their plan. An
 * override replaces the plan's value, higher or lower; "Plan default" keeps the plan's.
 */
export const AdminTeacherPlanLimitsDialog: React.FC<{ target: PlanLimitsTarget | null; onClose: () => void }> = ({ target, onClose }) => {
  const teacherId = target?.teacherId ?? null;
  const { data, isError, error, refetch } = useAdminTeacherPlanLimitsQuery(teacherId);
  const mutation = useAdminSetTeacherPlanLimitsMutation();
  const loaded = !!data && data.teacherId === teacherId;
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    setDraft(loaded ? draftFrom(data) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacherId, loaded, data?.updatedAt]);

  const { overrides, error: draftError } = useMemo(
    () => (draft ? overridesFrom(draft) : { overrides: {}, error: null }),
    [draft]
  );
  const hasSaved = loaded && (Object.keys(data.overrides.publish ?? {}).length > 0 || Object.keys(data.overrides).some((k) => k !== "publish"));

  const setRow = (key: NumericKey, patch: Partial<{ mode: Mode; value: string }>) =>
    setDraft((d) => (d ? { ...d, [key]: { ...d[key], ...patch } } : d));

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!target || !draft || draftError || mutation.isPending) return;
    mutation.mutate({ teacherId: target.teacherId, overrides, note: draft.note.trim() || null }, { onSuccess: onClose });
  };

  const reset = () => {
    if (!target || mutation.isPending) return;
    mutation.mutate({ teacherId: target.teacherId, overrides: {}, note: null }, { onSuccess: onClose });
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className={styles.content}>
        <DialogHeader>
          <div className={styles.header}>
            <span className={styles.icon} aria-hidden="true">
              <SlidersHorizontal size={20} />
            </span>
            <div>
              <DialogTitle>Plan limits</DialogTitle>
              <DialogDescription>
                {target?.teacherName}
                {loaded ? ` - on the ${data.planBaseName} plan` : ""}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {isError ? (
          <div className={styles.error} role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{parseErrorMessage(error) || "Could not load this teacher's limits."}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : !loaded || !draft ? (
          <div className={styles.rows}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} style={{ height: "2.5rem", width: "100%" }} />
            ))}
          </div>
        ) : (
          <form onSubmit={save} className={styles.form} noValidate>
            <p className={styles.help}>
              A custom value replaces the plan's limit for this teacher only, higher or lower, and stays when their plan changes.
              Items already live are never taken down.
            </p>

            <div className={styles.rows} role="table" aria-label="Limits">
              <div className={`${styles.row} ${styles.rowHead}`} role="row">
                <span role="columnheader">Limit</span>
                <span role="columnheader">Plan</span>
                <span role="columnheader">Set to</span>
                <span role="columnheader" className={styles.num}>In use</span>
              </div>
              {ROWS.map(({ key, label, usedLabel }) => {
                const row = draft[key];
                return (
                  <div key={key} className={`${styles.row} ${row.mode !== "plan" ? styles.rowChanged : ""}`} role="row">
                    <span className={styles.label} role="cell">{capitalize(label)}</span>
                    <span className={styles.planValue} role="cell" data-label="Plan">{showLimit(readLimit(data.planLimits, key))}</span>
                    <span className={styles.control} role="cell">
                      <Select
                        value={row.mode}
                        onValueChange={(v) => {
                          const planValue = readLimit(data.planLimits, key);
                          setRow(key, {
                            mode: v as Mode,
                            ...(v === "custom" && row.value.trim() === "" ? { value: String(planValue ?? 0) } : {}),
                          });
                        }}
                      >
                        <SelectTrigger className={styles.select} aria-label={`${label}: how to set`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="plan">Plan default</SelectItem>
                          <SelectItem value="custom">Custom number</SelectItem>
                          <SelectItem value="unlimited">Unlimited</SelectItem>
                        </SelectContent>
                      </Select>
                      {row.mode === "custom" && (
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          className={styles.number}
                          aria-label={`${label}: custom limit`}
                          value={row.value}
                          onChange={(e) => setRow(key, { value: e.target.value })}
                        />
                      )}
                    </span>
                    <span className={styles.num} role="cell" title={usedLabel} data-label="In use">
                      {readUsed(data, key).toLocaleString("en-IN")}
                    </span>
                  </div>
                );
              })}
              <div className={`${styles.row} ${draft.expiryPlans !== "plan" ? styles.rowChanged : ""}`} role="row">
                <span className={styles.label} role="cell">Expiry and variable pricing</span>
                <span className={styles.planValue} role="cell" data-label="Plan">{data.planLimits.expiryPlans ? "On" : "Off"}</span>
                <span className={styles.control} role="cell">
                  <Select
                    value={draft.expiryPlans}
                    onValueChange={(v) => setDraft((d) => (d ? { ...d, expiryPlans: v as Draft["expiryPlans"] } : d))}
                  >
                    <SelectTrigger className={styles.select} aria-label="Expiry and variable pricing">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="plan">Plan default</SelectItem>
                      <SelectItem value="on">On</SelectItem>
                      <SelectItem value="off">Off</SelectItem>
                    </SelectContent>
                  </Select>
                </span>
                <span className={styles.num} role="cell">-</span>
              </div>
            </div>

            <label className={styles.field}>
              <span>Internal note</span>
              <Textarea
                rows={2}
                maxLength={1000}
                placeholder="Why these limits were set, e.g. agreed on a call"
                value={draft.note}
                onChange={(e) => setDraft((d) => (d ? { ...d, note: e.target.value } : d))}
              />
            </label>

            {draftError && (
              <p className={styles.fieldError} role="alert">
                {draftError}
              </p>
            )}

            <DialogFooter className={styles.footer}>
              <Button type="button" variant="outline" onClick={reset} disabled={!hasSaved || mutation.isPending}>
                <RotateCcw size={16} /> Reset to plan
              </Button>
              <div className={styles.footerActions}>
                <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!!draftError || mutation.isPending}>
                  {mutation.isPending ? "Saving..." : "Save"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};