import React, { useState } from "react";
import { useDebounce } from "use-debounce";
import { toast } from "sonner";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import {
  STORE_OLD_NAME_HELD_DAYS,
  STORE_RENAME_EVERY_DAYS,
  STORE_ROOT_DOMAIN,
  storeHost,
  storeNameProblem,
} from "../helpers/storeRules";
import { useCreateStore, useRenameStore, useSetStoreSubdomain, useStoreNameCheck } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { Input } from "./Input";
import { Switch } from "./Switch";
import styles from "./StoreDomainSection.module.css";

type Store = NonNullable<TeacherStoreOverview["store"]>;

const formatDate = (date: Date) =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

/** The name field with its live check. Used to create the website and to rename it. */
const NameForm = ({
  initial,
  current,
  submitLabel,
  pendingLabel,
  pending,
  hint,
  onSubmit,
  onCancel,
}: {
  initial: string;
  current?: string;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  hint: string;
  onSubmit: (name: string) => void;
  onCancel?: () => void;
}) => {
  const [name, setName] = useState(initial);
  const [settled] = useDebounce(name, 400);
  const unchanged = name === current;
  const problem = name && !unchanged ? storeNameProblem(name) : null;
  const check = useStoreNameCheck(settled, settled === name && !unchanged);
  const answer = settled === name && check.data?.name === name ? check.data : null;

  const refusal = problem ?? answer?.problem ?? null;
  const free = !unchanged && !problem && answer?.problem === null;
  const status = refusal
    ? refusal
    : free
      ? `${storeHost(name)} is free.`
      : name && !unchanged && !problem
        ? check.isError
          ? "Could not check this name. You can still try it."
          : "Checking..."
        : hint;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name || unchanged || refusal || pending) return;
    onSubmit(name);
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.label} htmlFor="store-name">
        Website name
      </label>
      <div className={styles.nameRow}>
        <Input
          id="store-name"
          className={styles.nameInput}
          value={name}
          onChange={(event) => setName(event.target.value.toLowerCase().replace(/[\s_]+/g, "-"))}
          placeholder="your-academy"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={30}
          aria-invalid={refusal ? true : undefined}
          aria-describedby="store-name-status"
        />
        <span className={styles.suffix}>.{STORE_ROOT_DOMAIN}</span>
      </div>
      <p id="store-name-status" className={styles.fieldStatus} data-tone={refusal ? "error" : free ? "good" : undefined} aria-live="polite">
        {status}
      </p>
      <div className={styles.actions}>
        <Button type="submit" disabled={!name || unchanged || !!refusal || pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
};

const CreateStore = ({ suggestedName }: { suggestedName: string }) => {
  const create = useCreateStore();
  return (
    <section className={styles.panel} aria-labelledby="store-create-title">
      <h2 id="store-create-title" className={styles.title}>
        Create your website
      </h2>
      <p className={styles.text}>
        Your published test series, courses and notes appear on it under your academy name. Pick a name to start. You can connect
        your own domain afterwards.
      </p>
      <NameForm
        initial={suggestedName}
        submitLabel="Create website"
        pendingLabel="Creating..."
        pending={create.isPending}
        hint="3 to 30 letters, digits or hyphens."
        onSubmit={(name) =>
          create.mutate(name, {
            onSuccess: () => toast.success("Your website is live."),
            onError: (error) => toast.error(errorText(error)),
          })
        }
      />
    </section>
  );
};

const ManageStore = ({ store, connectedDomain }: { store: Store; connectedDomain: string | null }) => {
  const [renaming, setRenaming] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const rename = useRenameStore();
  const setSubdomain = useSetStoreSubdomain();
  const host = storeHost(store.handle);

  const switchTo = (enabled: boolean) =>
    setSubdomain.mutate(enabled, {
      onSuccess: () => {
        setConfirmOff(false);
        toast.success(enabled ? `${host} is on.` : `${host} is off.`);
      },
      onError: (error) => toast.error(errorText(error)),
    });

  const switchText = connectedDomain
    ? `Sends visitors to www.${connectedDomain}.`
    : store.subdomainEnabled
      ? "Your website opens here. Switched off, visitors go to your Testkart profile."
      : "Off. Visitors go to your Testkart profile.";

  return (
    <section className={styles.panel} aria-labelledby="store-name-title">
      <h2 id="store-name-title" className={styles.title}>
        teachapp.in address
      </h2>

      <div className={styles.settingRow}>
        <div className={styles.settingText}>
          <p className={styles.settingName}>{host}</p>
          <p className={styles.text} id="store-switch-text">
            {switchText}
          </p>
        </div>
        {!connectedDomain && (
          <Switch
            checked={store.subdomainEnabled}
            disabled={setSubdomain.isPending}
            onCheckedChange={(enabled) => (enabled ? switchTo(true) : setConfirmOff(true))}
            aria-label={`Open website at ${host}`}
            aria-describedby="store-switch-text"
          />
        )}
      </div>

      {renaming ? (
        <NameForm
          initial={store.handle}
          current={store.handle}
          submitLabel="Change name"
          pendingLabel="Changing..."
          pending={rename.isPending}
          hint={`${host} will redirect to the new name for ${STORE_OLD_NAME_HELD_DAYS} days. You can change it once every ${STORE_RENAME_EVERY_DAYS} days.`}
          onCancel={() => setRenaming(false)}
          onSubmit={(name) =>
            rename.mutate(name, {
              onSuccess: () => {
                setRenaming(false);
                toast.success(`Your website name is now ${name}.`);
              },
              onError: (error) => toast.error(errorText(error)),
            })
          }
        />
      ) : (
        <div className={styles.actions}>
          <Button size="sm" variant="outline" onClick={() => setRenaming(true)}>
            Change name
          </Button>
          {store.nextRenameAt && (
            <span className={styles.note}>
              New names from {formatDate(store.nextRenameAt)}. You can go back to your last name any time in its{" "}
              {STORE_OLD_NAME_HELD_DAYS} days.
            </span>
          )}
        </div>
      )}

      <Dialog open={confirmOff} onOpenChange={setConfirmOff}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Switch off {host}?</DialogTitle>
            <DialogDescription>
              Your website goes offline and visitors are sent to your Testkart profile. Your name stays yours and you can switch it
              back on any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOff(false)}>
              Keep it on
            </Button>
            <Button onClick={() => switchTo(false)} disabled={setSubdomain.isPending}>
              {setSubdomain.isPending ? "Switching off..." : "Switch off"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

type Props =
  | { store: null; suggestedName: string }
  | { store: Store; domain: TeacherStoreOverview["domain"] };

/** Creates the website, or manages its teachapp.in name once it exists. */
export const StoreNameSection = (props: Props) =>
  props.store ? (
    <ManageStore store={props.store} connectedDomain={props.domain?.status === "connected" && !props.domain.down ? props.domain.domain : null} />
  ) : (
    <CreateStore suggestedName={props.suggestedName} />
  );
