import React, { useState } from "react";
import { Check, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { cleanDomain, domainProblem, storeHost } from "../helpers/storeRules";
import { useCheckStoreDomain, useConnectStoreDomain, useRemoveStoreDomain } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { Input } from "./Input";
import { StoreCopyButton } from "./StoreCopyButton";
import { TeacherStatusPill, type TeacherItemStatus } from "./TeacherStatusPill";
import styles from "./StoreDomainSection.module.css";

type Domain = NonNullable<TeacherStoreOverview["domain"]>;

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

const PILLS: Record<Domain["status"], { status: TeacherItemStatus; label: string }> = {
  pending: { status: "review", label: "Waiting for your records" },
  verified: { status: "scheduled", label: "One step left" },
  connected: { status: "live", label: "Connected" },
};

const DOWN_PILL: { status: TeacherItemStatus; label: string } = { status: "rejected", label: "Not working" };

const ConnectForm = () => {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const connect = useConnectStoreDomain();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (connect.isPending) return;
    const domain = cleanDomain(raw);
    const problem = domainProblem(domain);
    setError(problem);
    if (!problem) connect.mutate(domain, { onError: (e) => setError(errorText(e)) });
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label className={styles.label} htmlFor="store-domain">
        Your domain
      </label>
      <div className={styles.nameRow}>
        <Input
          id="store-domain"
          className={styles.nameInput}
          value={raw}
          onChange={(event) => {
            setRaw(event.target.value);
            setError(null);
          }}
          placeholder="yourname.com"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby="store-domain-status"
        />
        <Button type="submit" disabled={!raw.trim() || connect.isPending}>
          {connect.isPending ? "Adding..." : "Add domain"}
        </Button>
      </div>
      <p id="store-domain-status" className={styles.fieldStatus} data-tone={error ? "error" : undefined} aria-live="polite">
        {error ?? "You need to own the domain already. Setup uses a free Cloudflare account in your name."}
      </p>
    </form>
  );
};

const Records = ({ target }: { target: string }) => (
  <dl className={styles.records}>
    {["@", "www"].map((name) => (
      <div key={name} className={styles.record}>
        <div>
          <dt>Type</dt>
          <dd>CNAME</dd>
        </div>
        <div>
          <dt>Name</dt>
          <dd>{name}</dd>
        </div>
        <div className={styles.recordTarget}>
          <dt>Target</dt>
          <dd>{target}</dd>
        </div>
        <StoreCopyButton text={target} label={`target for the ${name} record`} />
      </div>
    ))}
  </dl>
);

const Step = ({ index, title, state, children }: { index: number; title: string; state: "done" | "now" | "later"; children?: React.ReactNode }) => (
  <li className={styles.step} data-state={state} aria-current={state === "now" ? "step" : undefined}>
    <span className={styles.stepMark} aria-hidden="true">
      {state === "done" ? <Check size={14} /> : index}
    </span>
    <div className={styles.stepBody}>
      <h3 className={styles.stepTitle}>
        {title}
        {state === "done" && <span className={styles.srOnly}> (done)</span>}
      </h3>
      {state !== "done" && children}
    </div>
  </li>
);

const SetupSteps = ({ domain }: { domain: Domain }) => {
  const verified = domain.status === "verified";
  return (
    <ol className={styles.steps}>
      <Step index={1} title="Move the domain to your Cloudflare account" state={verified ? "done" : "now"}>
        <ul className={styles.list}>
          <li>
            Sign up at{" "}
            <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noreferrer">
              cloudflare.com
            </a>{" "}
            and add {domain.domain} on the Free plan.
          </li>
          <li>If you use email on this domain, check that Cloudflare copied its MX and TXT records.</li>
          <li>Where you bought the domain, turn off DNSSEC if it is on, then replace the nameservers with the two Cloudflare gives you.</li>
        </ul>
      </Step>
      <Step index={2} title="Add two DNS records" state={verified ? "done" : "now"}>
        <ul className={styles.list}>
          <li>In Cloudflare, open DNS and delete any A, AAAA or CNAME records named {domain.domain} or www.</li>
          <li>Add the two records below. Set both to DNS only (grey cloud) for now.</li>
        </ul>
        <Records target={domain.target} />
        <p className={styles.text}>Then press Check now. New nameservers can take a few hours to work.</p>
      </Step>
      <Step index={3} title="Turn on Cloudflare protection" state={verified ? "now" : "later"}>
        {verified ? (
          <>
            <ul className={styles.list}>
              <li>In Cloudflare, open SSL/TLS and set the mode to Full (strict). Do this first.</li>
              <li>In DNS, switch both records to Proxied (orange cloud).</li>
            </ul>
            <p className={styles.text}>Then press Check now.</p>
          </>
        ) : (
          <p className={styles.text}>We show you how once your records are found.</p>
        )}
      </Step>
    </ol>
  );
};

const RepairSteps = ({ handle, domain, subdomainEnabled }: { handle: string; domain: Domain; subdomainEnabled: boolean }) => (
  <>
    <p className={styles.text}>
      Your website does not open at www.{domain.domain}.{" "}
      {subdomainEnabled
        ? `Until it does, students can use ${storeHost(handle)}.`
        : `${storeHost(handle)} is switched off, so switch it on in Overview to keep your website open.`}
    </p>
    <ul className={styles.list}>
      <li>Check that the domain has not expired where you bought it.</li>
      <li>In Cloudflare, open DNS and check that both records below are there and set to Proxied (orange cloud).</li>
    </ul>
    <Records target={domain.target} />
    <p className={styles.text}>Then press Check now. Your domain takes over again once the check passes.</p>
  </>
);

const ManageDomain = ({
  handle,
  domain,
  subdomainEnabled,
  canChange,
}: {
  handle: string;
  domain: Domain;
  subdomainEnabled: boolean;
  canChange: boolean;
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const check = useCheckStoreDomain();
  const remove = useRemoveStoreDomain();
  const connected = domain.status === "connected";
  const working = connected && !domain.down;
  const pill = domain.down ? DOWN_PILL : PILLS[domain.status];

  return (
    <>
      <div className={styles.domainRow}>
        <p className={styles.settingName}>{domain.domain}</p>
        <TeacherStatusPill status={pill.status} label={pill.label} />
      </div>

      {!canChange ? (
        <p className={styles.text}>
          {connected
            ? `Visitors to ${domain.domain} go to your Testkart profile for now. Your website opens there again when your plan includes one.`
            : "Setup can continue when your plan includes a website."}
        </p>
      ) : domain.down ? (
        <RepairSteps handle={handle} domain={domain} subdomainEnabled={subdomainEnabled} />
      ) : connected ? (
        <p className={styles.text}>
          Your website opens at www.{domain.domain}. {domain.domain} and {storeHost(handle)} send visitors there. Keep the two
          Cloudflare records as they are.
        </p>
      ) : (
        <SetupSteps domain={domain} />
      )}

      {canChange && domain.checkedAt && domain.problem && (
        <div className={styles.problem} role="status">
          <CircleAlert size={16} aria-hidden="true" />
          <div>
            <p className={styles.problemTitle}>From the last check</p>
            <p className={styles.problemText}>{domain.problem}</p>
          </div>
        </div>
      )}

      <div className={styles.actions}>
        {canChange && (
          <Button
            variant={working ? "outline" : "primary"}
            onClick={() =>
              check.mutate(undefined, {
                onSuccess: (next) => {
                  if (next.domain?.status === "connected" && !next.domain.down && !working) toast.success("Your domain is connected.");
                },
                onError: (error) => toast.error(errorText(error)),
              })
            }
            disabled={check.isPending}
          >
            {check.isPending ? "Checking..." : "Check now"}
          </Button>
        )}
        <Button variant="ghost" onClick={() => setConfirmRemove(true)} disabled={check.isPending}>
          Remove domain
        </Button>
      </div>

      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {domain.domain}?</DialogTitle>
            <DialogDescription>
              {working
                ? `Your website stops opening at www.${domain.domain}, and links students saved there stop working. ${storeHost(handle)} takes over if it is switched on.`
                : domain.down
                  ? `${storeHost(handle)} stays your website address. If you add this domain again, the records get a new target.`
                  : "Your setup progress is lost. If you add this domain again, the records get a new target."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Keep domain
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => toast.success(`${domain.domain} is removed.`),
                  onError: (error) => toast.error(errorText(error)),
                })
              }
            >
              {remove.isPending ? "Removing..." : "Remove domain"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

/** Connects a domain the teacher owns, step by step, and shows its state afterwards. */
export const StoreDomainSection = ({
  handle,
  domain,
  subdomainEnabled,
  canChange,
}: {
  handle: string;
  domain: Domain | null;
  subdomainEnabled: boolean;
  canChange: boolean;
}) => (
  <section className={styles.panel} aria-labelledby="store-domain-title">
    <h2 id="store-domain-title" className={styles.title}>
      Your own domain
    </h2>
    {domain ? (
      <ManageDomain handle={handle} domain={domain} subdomainEnabled={subdomainEnabled} canChange={canChange} />
    ) : (
      <>
        <p className={styles.text}>
          Open your website on a domain you own, such as yourname.com. Your teachapp.in address then sends visitors there.
        </p>
        <ConnectForm />
      </>
    )}
  </section>
);
