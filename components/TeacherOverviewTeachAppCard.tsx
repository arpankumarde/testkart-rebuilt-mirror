import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { useTeacherStore } from "../helpers/useTeacherStore";
import { Skeleton } from "./Skeleton";
import { StoreCopyButton } from "./StoreCopyButton";
import { TeacherOverviewTeachAppPromo } from "./TeacherOverviewTeachAppPromo";
import card from "./TeacherOverviewTeachAppPromo.module.css";
import styles from "./TeacherOverviewTeachAppCard.module.css";

type Action = { label: string; to: string; external?: boolean };

type Content = {
  title: string;
  text: string;
  /** The website's address, shown with a copy button while it opens. */
  host?: string;
  primary: Action;
  secondary?: Action;
};

const MANAGE: Action = { label: "Manage TeachApp", to: "/teacher/website" };
const DOMAIN_PATH = "/teacher/website/domain";

/** What a live website still needs from its domain, or how to use it when nothing is missing. */
const liveDetails = (domain: TeacherStoreOverview["domain"]): { text: string; secondary: Action } => {
  if (!domain) {
    return {
      text: "Share this link with your students. You can also open your website on a domain you own, such as yourname.com.",
      secondary: { label: "Connect your domain", to: DOMAIN_PATH },
    };
  }
  if (domain.down) {
    return {
      text: `${domain.domain} is not working right now. Until it is fixed, students can use this link.`,
      secondary: { label: "Fix your domain", to: DOMAIN_PATH },
    };
  }
  if (domain.status !== "connected") {
    return {
      text: `Students can use this link now. Finish the setup to open your website on ${domain.domain}.`,
      secondary: { label: "Finish domain setup", to: DOMAIN_PATH },
    };
  }
  return {
    text: "Share this link with your students. They buy from your own store, under your brand.",
    secondary: MANAGE,
  };
};

/** Null when the teacher has no website and no plan that includes one. */
const contentFor = ({ eligible, store, domain }: TeacherStoreOverview): Content | null => {
  if (!store) {
    return eligible
      ? {
          title: "Create your website.",
          text: "Your plan includes your own website. Pick a name and your published tests, courses and notes appear on it under your brand.",
          primary: { label: "Create website", to: "/teacher/website" },
        }
      : null;
  }
  switch (store.state) {
    case "live":
      return {
        title: "Your website is live.",
        host: store.host,
        primary: { label: "Open website", to: `https://${store.host}`, external: true },
        ...liveDetails(domain),
      };
    case "off":
      return {
        title: "Your website is switched off.",
        text: "Visitors go to your Testkart profile for now. Switch it on again in TeachApp.",
        primary: MANAGE,
      };
    case "plan_ended":
      return {
        title: "Your website is offline.",
        text: "Your plan does not include a website any more, so visitors go to your Testkart profile. Your name stays reserved.",
        primary: { label: "See plans", to: "/teacher/subscription" },
        secondary: MANAGE,
      };
    case "suspended":
      return {
        title: "Your website is suspended.",
        text: "Visitors go to your Testkart profile for now. Contact support to sort it out.",
        primary: { label: "Contact support", to: "/teacher/support" },
      };
  }
};

/** Links to TeachApp, which has its own error state, so it suits teachers with and without a website. */
const NOT_LOADED: Content = {
  title: "Your brand. Your app.",
  text: "Your own website and its settings are in TeachApp.",
  primary: { label: "Open TeachApp", to: "/teacher/website" },
};

const Card = ({ content }: { content: Content }) => {
  const { title, text, host, primary, secondary } = content;
  return (
    <section className={card.card} aria-labelledby="teachapp-card-title">
      <span className={card.dots} aria-hidden="true" />
      <h2 id="teachapp-card-title" className={`${card.title} ${styles.title}`}>
        {title}
      </h2>
      {host && (
        <div className={styles.addressRow}>
          <p className={styles.address}>{host}</p>
          <StoreCopyButton text={`https://${host}`} label="website link" />
        </div>
      )}
      <p className={card.subtitle}>{text}</p>
      <div className={card.actions}>
        {primary.external ? (
          <a href={primary.to} target="_blank" rel="noopener noreferrer" className={card.primaryCta}>
            {primary.label}
            <span className={card.arrowDot} aria-hidden="true">
              <ExternalLink size={13} />
            </span>
          </a>
        ) : (
          <Link to={primary.to} className={card.primaryCta}>
            {primary.label}
            <span className={card.arrowDot} aria-hidden="true">
              <ArrowRight size={13} />
            </span>
          </Link>
        )}
        {secondary && (
          <Link to={secondary.to} className={card.secondaryCta}>
            {secondary.label}
          </Link>
        )}
      </div>
    </section>
  );
};

const Loading = () => (
  <div className={card.card} aria-busy="true">
    <Skeleton style={{ height: "2rem", width: "60%" }} />
    <Skeleton style={{ height: "4.5rem", width: "90%" }} />
    <Skeleton style={{ height: "2.75rem", width: "12rem", borderRadius: "999px" }} />
  </div>
);

export const TeacherOverviewTeachAppCardView = ({ data }: { data: TeacherStoreOverview }) => {
  const content = contentFor(data);
  return content ? <Card content={content} /> : <TeacherOverviewTeachAppPromo />;
};

/**
 * The Overview's TeachApp slot, for account owners only. Teachers with a website see its state and
 * next step; the promo is only for those without one.
 */
export const TeacherOverviewTeachAppCard = () => {
  const { data, isError } = useTeacherStore();
  if (data) return <TeacherOverviewTeachAppCardView data={data} />;
  return isError ? <Card content={NOT_LOADED} /> : <Loading />;
};