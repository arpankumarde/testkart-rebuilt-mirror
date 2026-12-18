import React from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { CheckCircle2, ExternalLink, Globe, Lock } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { useTeacherStore } from "../helpers/useTeacherStore";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { StoreCopyButton } from "./StoreCopyButton";
import { TeacherPageHeader } from "./TeacherPageHeader";
import { TeacherStatusPill, type TeacherItemStatus } from "./TeacherStatusPill";
import styles from "./TeachAppScreen.module.css";

type Store = NonNullable<TeacherStoreOverview["store"]>;

const STATES: Record<Store["state"], { pill: TeacherItemStatus; label: string; text: string }> = {
  live: { pill: "live", label: "Live", text: "Students can open your website at this address." },
  off: {
    pill: "draft",
    label: "Switched off",
    text: "Visitors go to your Testkart profile. Switch the teachapp.in address on below to open your website again.",
  },
  plan_ended: {
    pill: "rejected",
    label: "Offline",
    text: "Your plan does not include a website any more, so visitors go to your Testkart profile. Your name stays reserved.",
  },
  suspended: {
    pill: "rejected",
    label: "Suspended",
    text: "Your website is suspended and visitors go to your Testkart profile. Contact support to sort it out.",
  },
};

export const TeachAppAddressPanel = ({ store }: { store: Store }) => {
  const state = STATES[store.state];
  const url = `https://${store.host}`;
  return (
    <section className={styles.panel} aria-label="Your website address">
      <div className={styles.addressRow}>
        <span className={styles.tile} aria-hidden="true">
          <Globe size={22} />
        </span>
        <p className={styles.address}>{store.host}</p>
        <TeacherStatusPill status={state.pill} label={state.label} />
      </div>
      <p className={styles.text}>{state.text}</p>
      <div className={styles.actions}>
        {store.state === "live" && (
          <Button asChild size="sm">
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open website
            </a>
          </Button>
        )}
        {store.state === "live" && <StoreCopyButton text={url} label="website link" />}
        {store.state === "plan_ended" && (
          <Button asChild size="sm">
            <Link to="/teacher/subscription">See plans</Link>
          </Button>
        )}
        {store.state === "suspended" && (
          <Button asChild size="sm">
            <Link to="/teacher/support">Contact support</Link>
          </Button>
        )}
      </div>
    </section>
  );
};

export const TeachAppLockedPanel = ({ manager = false }: { manager?: boolean }) => (
  <section className={styles.panel} aria-labelledby="website-locked-title">
    <span className={styles.tile} aria-hidden="true">
      <Lock size={22} />
    </span>
    <h2 id="website-locked-title" className={styles.title}>
      Your own branded website
    </h2>
    <p className={styles.text}>
      Showcase your test series, courses, study notes and bundles on a website under your own name. Website activation and management are included with the Business plan.
    </p>
    <ul className={styles.benefits}>
      {["Website with your own name and branding", "A dedicated teachapp.in address or your custom domain", "Your published products in one place", "Manage your website contact details and pages"].map((benefit) => (
        <li key={benefit}>
          <CheckCircle2 size={16} aria-hidden="true" />
          {benefit}
        </li>
      ))}
    </ul>
    {manager && <p className={styles.text}>Only the account owner can activate or manage the website.</p>}
    <div className={styles.actions}>
      {!manager && (
        <Button asChild>
          <Link to="/teacher/subscription">Explore Business plan</Link>
        </Button>
      )}
    </div>
  </section>
);

/** A short message with an optional action, in the same card as every other TeachApp panel. */
export const TeachAppNotice = ({
  title,
  text,
  alert = false,
  children,
}: {
  title: string;
  text?: string;
  alert?: boolean;
  children?: React.ReactNode;
}) => (
  <section className={styles.panel} role={alert ? "alert" : undefined}>
    <h2 className={styles.title}>{title}</h2>
    {text && <p className={styles.text}>{text}</p>}
    <div className={styles.actions}>{children}</div>
  </section>
);

export const TeachAppLoading = () => (
  <div className={styles.panel} aria-busy="true">
    <Skeleton style={{ height: "2rem", width: "60%" }} />
    <Skeleton style={{ height: "1rem", width: "80%" }} />
    <Skeleton style={{ height: "2.25rem", width: "9rem" }} />
  </div>
);

/** The frame of every TeachApp settings page: title, owner check, loading and error states. */
export const TeachAppScreen = ({
  title,
  wide = false,
  children,
}: {
  title: string;
  wide?: boolean;
  children: (data: TeacherStoreOverview) => React.ReactNode;
}) => {
  const { authState } = useAuth();
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole !== "manager";
  const { data, isError, refetch, isFetching } = useTeacherStore(isOwner);

  return (
    <>
      <Helmet>
        <title>{`${title} - TeachApp - Testkart`}</title>
        <meta name="description" content="Name your website, connect your own domain, and write its contact details and legal pages." />
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title={title} />
        <div className={styles.stack} style={wide ? {maxWidth:"100%"} : undefined}>
          {authState.type === "authenticated" && !isOwner ? (
            <TeachAppLockedPanel manager />
          ) : data ? (
            children(data)
          ) : isError ? (
            <TeachAppNotice
              alert
              title="Your website details did not load"
              text="Check your connection and try again. Your website itself is not affected."
            >
              <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
                Try again
              </Button>
            </TeachAppNotice>
          ) : (
            <TeachAppLoading />
          )}
        </div>
      </div>
    </>
  );
};