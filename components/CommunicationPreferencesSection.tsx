import React, { useState } from "react";
import { BellRing, Check, Info, Mail, MessageCircle, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "./Switch";
import { Skeleton } from "./Skeleton";
import {
  useCommunicationPreferencesQuery,
  useSaveCommunicationPreferenceMutation,
} from "../helpers/useCommunicationPreferences";
import { PROMOTIONAL_CHANNELS, type PromotionalChannel } from "../helpers/communicationPreferences";
import styles from "./CommunicationPreferencesSection.module.css";

/**
 * The account's communication preferences, shared by the student profile and
 * the teacher settings page.
 *
 * Only promotional messages can be switched off, one switch per channel
 * (email, SMS, WhatsApp). Service and transactional messages are listed as
 * always on, because they are: OTPs, orders, payouts and account notices go to
 * everyone on email and SMS. helpers/communicationPreferences holds which
 * email_unsubscribes lists each switch writes.
 *
 * Both pages render it behind a comment for now - the section is built but not
 * shown to students or teachers yet. See
 * static/__dev/notes/communication-preferences.md before unhiding it.
 */

type ChannelCopy = {
  label: string;
  icon: React.ReactNode;
  description: string;
};

const PROMOTIONAL_COPY: Record<PromotionalChannel, ChannelCopy> = {
  email: {
    label: "Email",
    icon: <Mail size={18} />,
    description: "New test series and courses, offers and study tips.",
  },
  sms: {
    label: "SMS",
    icon: <MessageSquare size={18} />,
    description: "Short texts about offers and new launches.",
  },
  whatsapp: {
    label: "WhatsApp",
    icon: <MessageCircle size={18} />,
    description: "Reminders and offers on the number on your account.",
  },
};

const SERVICE_ROWS: ChannelCopy[] = [
  {
    label: "Email",
    icon: <Mail size={18} />,
    description: "Sign-in codes, order confirmations, invoices and account notices.",
  },
  {
    label: "SMS",
    icon: <MessageSquare size={18} />,
    description: "One-time passwords and alerts you asked for.",
  },
];

export const CommunicationPreferencesSection: React.FC<{ id?: string }> = ({ id }) => {
  const { data, error } = useCommunicationPreferencesQuery();
  const saveMutation = useSaveCommunicationPreferenceMutation();
  const [pendingChannel, setPendingChannel] = useState<PromotionalChannel | null>(null);

  const serviceDescription =
    data?.role === "teacher"
      ? "Everything you need to run your account: sign-in codes, payouts, content review results and policy notices."
      : "Everything tied to your account: sign-in codes, orders, invoices and test reminders you asked for.";

  const handleToggle = (channel: PromotionalChannel, enabled: boolean) => {
    setPendingChannel(channel);
    const label = PROMOTIONAL_COPY[channel].label;
    toast.promise(
      saveMutation.mutateAsync({ channel, enabled }).finally(() => setPendingChannel(null)),
      {
        loading: "Saving your preference...",
        success: enabled ? `${label} updates are on.` : `${label} updates are off.`,
        error: (err) => (err instanceof Error ? err.message : "Could not save your preference."),
      }
    );
  };

  const header = (
    <div className={styles.cardHeader}>
      <div className={styles.cardIconWrapper}>
        <BellRing size={20} />
      </div>
      <div>
        <h2 className={styles.cardTitle}>Communication preferences</h2>
        <p className={styles.cardDescription}>
          Choose which promotional messages you want. Service messages always reach you.
        </p>
      </div>
    </div>
  );

  if (error) {
    return (
      <div id={id} className={styles.card}>
        {header}
        <div className={styles.cardContent}>
          <p className={styles.errorText}>
            {error instanceof Error ? error.message : "Could not load your communication preferences."}
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div id={id} className={styles.card}>
        {header}
        <div className={styles.cardContent}>
          <Skeleton style={{ height: "4rem", width: "100%" }} />
          <Skeleton style={{ height: "4rem", width: "100%" }} />
          <Skeleton style={{ height: "4rem", width: "100%" }} />
        </div>
      </div>
    );
  }

  return (
    <div id={id} className={styles.card}>
      {header}
      <div className={styles.cardContent}>
        <div className={styles.group}>
          <h3 className={styles.groupTitle}>Promotional</h3>
          <p className={styles.groupDescription}>
            Offers, launches and tips. Switch off any channel you do not want.
          </p>
          <div className={styles.rows}>
            {PROMOTIONAL_CHANNELS.map((channel) => {
              const copy = PROMOTIONAL_COPY[channel];
              const switchId = `promotional-${channel}`;
              const needsNumber = channel !== "email" && !data.hasMobileNumber;
              return (
                <div key={channel} className={styles.row}>
                  <span className={styles.rowIcon} aria-hidden="true">
                    {copy.icon}
                  </span>
                  <span className={styles.rowText}>
                    <label className={styles.rowLabel} htmlFor={switchId}>
                      {copy.label}
                    </label>
                    <p className={styles.rowDescription} id={`${switchId}-description`}>
                      {needsNumber ? "Add a mobile number to your account to receive these." : copy.description}
                    </p>
                  </span>
                  <span className={styles.rowAction}>
                    <Switch
                      id={switchId}
                      aria-describedby={`${switchId}-description`}
                      checked={data.promotional[channel]}
                      disabled={pendingChannel === channel}
                      onCheckedChange={(next) => handleToggle(channel, next)}
                    />
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className={styles.group}>
          <h3 className={styles.groupTitle}>Service and transactional</h3>
          <p className={styles.groupDescription}>{serviceDescription}</p>
          <div className={`${styles.rows} ${styles.rowsFixed}`}>
            {SERVICE_ROWS.map((row) => (
              <div key={row.label} className={styles.row}>
                <span className={styles.rowIcon} aria-hidden="true">
                  {row.icon}
                </span>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>{row.label}</span>
                  <p className={styles.rowDescription}>{row.description}</p>
                </span>
                <span className={styles.rowAction}>
                  <span className={styles.alwaysOn}>
                    <Check size={13} aria-hidden="true" /> Always on
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.note}>
          <Info size={16} className={styles.noteIcon} aria-hidden="true" />
          <p>
            Service and transactional messages cannot be switched off while your account is open. They are not
            marketing - they carry the codes, receipts and notices you need to use Testkart.
          </p>
        </div>
      </div>
    </div>
  );
};
