import React from "react";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { SUBMISSION_KIND_LABELS } from "./StoreSubmissionSheet";
import type { StoreSubmission } from "../endpoints/admin/store-submissions/list_GET.schema";
import { submissionSourceLabel } from "../helpers/submissionSourceLabel";
import { deviceSummary, formatDay, formatTime, NOT_CAPTURED_LABEL } from "../helpers/transactionDisplay";
import styles from "./StoreSubmissionsList.module.css";

const sourceOf = (item: StoreSubmission) => submissionSourceLabel(item) ?? "Not recorded";
const deviceOf = ({ client }: StoreSubmission) =>
  client && client.platform !== "unknown" ? deviceSummary(client) : NOT_CAPTURED_LABEL;
const contactOf = (item: StoreSubmission) => item.email || item.phone || "No contact given";
const storeOf = (item: StoreSubmission) => item.store?.name ?? "No website";

/** Website submissions as a table, or as cards when the list is narrow. */
export const StoreSubmissionsList: React.FC<{
  /** Undefined while loading. */
  rows: StoreSubmission[] | undefined;
  onOpen: (submission: StoreSubmission) => void;
}> = ({ rows, onOpen }) => {
  if (!rows) {
    return (
      <div className={styles.loading} aria-busy="true">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} style={{ height: "2.5rem", width: "100%" }} />
        ))}
      </div>
    );
  }

  const name = (item: StoreSubmission) => (
    <button
      type="button"
      className={styles.name}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(item);
      }}
    >
      {item.name || "No name given"}
    </button>
  );

  return (
    <div className={styles.results}>
      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Sent through</th>
              <th scope="col">Source</th>
              <th scope="col">Device and IP</th>
              <th scope="col" className={styles.dateColumn}>Received</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.key} onClick={() => onOpen(item)}>
                <td>
                  {name(item)}
                  <span className={styles.secondary} title={contactOf(item)}>{contactOf(item)}</span>
                </td>
                <td>
                  <span className={styles.line} title={item.title ?? undefined}>{item.title ?? SUBMISSION_KIND_LABELS[item.kind]}</span>
                  <span className={styles.secondary} title={storeOf(item)}>
                    {item.title ? `${SUBMISSION_KIND_LABELS[item.kind]}, ` : ""}
                    {storeOf(item)}
                  </span>
                </td>
                <td>
                  <span className={styles.line}>{sourceOf(item)}</span>
                  {item.utmCampaign && <span className={styles.secondary} title={item.utmCampaign}>{item.utmCampaign}</span>}
                </td>
                <td>
                  <span className={styles.line} title={deviceOf(item)}>{deviceOf(item)}</span>
                  <span className={styles.secondary} title={item.client?.ip ?? undefined}>{item.client?.ip ?? "No IP recorded"}</span>
                </td>
                <td>
                  <span className={styles.line}>{formatDay(item.createdAt)}</span>
                  <span className={styles.secondary}>{formatTime(item.createdAt)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.cards}>
        {rows.map((item) => (
          <article key={item.key} className={styles.card} onClick={() => onOpen(item)}>
            <div className={styles.cardHeader}>
              <div className={styles.person}>
                {name(item)}
                <span className={styles.secondary}>{contactOf(item)}</span>
              </div>
              <Badge variant="secondary">{SUBMISSION_KIND_LABELS[item.kind]}</Badge>
            </div>
            <dl className={styles.facts}>
              {[
                ["Website", storeOf(item)],
                ...(item.title ? [[item.kind === "event" ? "Event" : "Form", item.title]] : []),
                ["Source", sourceOf(item)],
                ["Device", deviceOf(item)],
                ["IP", item.client?.ip ?? "Not recorded"],
                ["Received", `${formatDay(item.createdAt)}, ${formatTime(item.createdAt)}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
};