import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Input } from "./Input";
import { Button } from "./Button";
import { Switch } from "./Switch";
import { useAutopilotSettingsMutation } from "../helpers/useAdminAutopilot";
import type { AutopilotDashboard } from "../helpers/autopilotDashboardData";
import styles from "./AutopilotTcoinOffers.module.css";

type Offer = AutopilotDashboard["tcoinOffers"][number];
type Draft = { shared: string; rows: Record<string, { enabled: boolean; limit: string; days: string }> };

/** The autopilot never gives fewer coins than this in one message, so a lower limit would give nothing. */
const SMALLEST_LIMIT = 5;
const LARGEST_LIMIT = 100000;

const wholeBetween = (text: string, min: number, max: number) => {
  const value = Number(text);
  return text.trim() !== "" && Number.isInteger(value) && value >= min && value <= max;
};

const toDraft = (offers: Offer[], sharedLimit: number): Draft => ({
  shared: String(sharedLimit),
  rows: Object.fromEntries(
    offers.map((offer) => [
      offer.key,
      { enabled: offer.enabled, limit: offer.dailyLimit === null ? "" : String(offer.dailyLimit), days: String(offer.expiryDays) },
    ])
  ),
});

/** Per playbook: whether its offer message gives Tcoins, how many a day and how long they last; plus the daily limit they share. */
export const AutopilotTcoinOffers = ({ offers, sharedLimit }: { offers: Offer[]; sharedLimit: number }) => {
  const mutation = useAutopilotSettingsMutation();
  // A string, so a refetch that only moves "given today" does not wipe an edit in progress.
  const saved = useMemo(() => JSON.stringify(toDraft(offers, sharedLimit)), [offers, sharedLimit]);
  const [draft, setDraft] = useState<Draft>(() => toDraft(offers, sharedLimit));

  useEffect(() => {
    setDraft(JSON.parse(saved) as Draft);
  }, [saved]);

  const setRow = (key: string, patch: Partial<Draft["rows"][string]>) =>
    setDraft((current) => ({ ...current, rows: { ...current.rows, [key]: { ...current.rows[key], ...patch } } }));

  const rows = offers.filter((offer) => draft.rows[offer.key]);
  const sharedValid = wholeBetween(draft.shared, 0, LARGEST_LIMIT);
  const limitsValid = rows.every(({ key }) => {
    const limit = draft.rows[key].limit.trim();
    return limit === "" || wholeBetween(limit, SMALLEST_LIMIT, LARGEST_LIMIT);
  });
  const daysValid = rows.every(({ key }) => wholeBetween(draft.rows[key].days, 1, 365));
  const problem = !sharedValid
    ? "The shared limit must be a whole number, 0 or more."
    : !limitsValid
      ? `A daily limit must be a whole number of ${SMALLEST_LIMIT} or more, or empty.`
      : !daysValid
        ? "Use whole days from 1 to 365."
        : null;
  const changed = JSON.stringify(draft) !== saved;
  const givenToday = offers.reduce((sum, offer) => sum + offer.givenToday, 0);

  const save = () =>
    mutation.mutate(
      {
        dailyTcoinLimit: Number(draft.shared),
        tcoinOffers: Object.fromEntries(
          rows.map(({ key }) => {
            const { enabled, limit } = draft.rows[key];
            return [key, { enabled, dailyLimit: limit.trim() === "" ? null : Number(limit) }];
          })
        ),
        tcoinExpiryDays: Object.fromEntries(rows.map(({ key }) => [key, Number(draft.rows[key].days)])),
      },
      {
        onSuccess: () => toast("Tcoin offers saved"),
        onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save"),
      }
    );

  return (
    <div className={styles.wrap}>
      <div className={styles.shared}>
        <div>
          <label className={styles.name} htmlFor="tcoins-shared-limit">
            All playbooks together
          </label>
          <div className={styles.hint}>
            The most Tcoins given in one day. {givenToday.toLocaleString("en-IN")} given today.
          </div>
        </div>
        <span className={styles.inputRow}>
          <Input
            id="tcoins-shared-limit"
            type="number"
            min={0}
            max={LARGEST_LIMIT}
            step={1}
            value={draft.shared}
            onChange={(e) => setDraft({ ...draft, shared: e.target.value })}
            disabled={mutation.isPending}
          />
          <span className={styles.unit}>a day</span>
        </span>
      </div>

      <ul className={styles.rows}>
        {rows.map((offer) => {
          const row = draft.rows[offer.key];
          const overShared = sharedValid && row.enabled && Number(row.limit) > Number(draft.shared);
          return (
            <li key={offer.key} className={styles.row}>
              <div className={styles.about}>
                <div className={styles.name}>{offer.label}</div>
                <div className={styles.hint}>
                  {row.enabled
                    ? overShared
                      ? "Above the limit for all playbooks, so that one applies."
                      : `${offer.givenToday.toLocaleString("en-IN")} given today`
                    : "Messages go out without Tcoins."}
                </div>
              </div>
              <label className={styles.switchLabel}>
                <Switch
                  aria-label={`Give Tcoins: ${offer.label}`}
                  checked={row.enabled}
                  onCheckedChange={(enabled) => setRow(offer.key, { enabled })}
                  disabled={mutation.isPending}
                />
                {row.enabled ? "On" : "Off"}
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Daily limit</span>
                <span className={styles.inputRow}>
                  <Input
                    type="number"
                    min={SMALLEST_LIMIT}
                    max={LARGEST_LIMIT}
                    step={1}
                    placeholder="No limit"
                    value={row.limit}
                    onChange={(e) => setRow(offer.key, { limit: e.target.value })}
                    disabled={mutation.isPending || !row.enabled}
                  />
                  <span className={styles.unit}>a day</span>
                </span>
              </label>
              <label className={styles.field}>
                <span className={styles.label}>Coins last</span>
                <span className={styles.inputRow}>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    value={row.days}
                    onChange={(e) => setRow(offer.key, { days: e.target.value })}
                    disabled={mutation.isPending || !row.enabled}
                  />
                  <span className={styles.unit}>days</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className={styles.actions}>
        {problem && (
          <span className={styles.invalid} role="alert">
            {problem}
          </span>
        )}
        <Button size="sm" onClick={save} disabled={problem !== null || !changed || mutation.isPending}>
          {mutation.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  );
};
