import React from "react";
import { Button } from "./Button";
import { useDecideDownloadRequest, useTeacherDownloadRequests } from "../helpers/useDownloadRequests";
import styles from "./TeacherDownloadRequests.module.css";

export const TeacherDownloadRequests: React.FC = () => {
  const { data } = useTeacherDownloadRequests();
  const decide = useDecideDownloadRequest();
  const requests = data?.requests ?? [];
  if (requests.length === 0) return null;

  return (
    <section className={styles.panel} aria-labelledby="download-requests-heading">
      <h2 id="download-requests-heading" className={styles.heading}>Download requests</h2>
      <p className={styles.help}>
        Allowing a request turns downloads on for that note for every buyer. To turn them off again, edit the note.
      </p>
      <ul className={styles.list}>
        {requests.map((r) => (
          <li key={r.id} className={styles.row}>
            <div className={styles.info}>
              <span className={styles.student}>{r.studentName}</span>
              <span className={styles.product}>{r.productTitle}</span>
              {r.message && <p className={styles.message}>{r.message}</p>}
            </div>
            <div className={styles.actions}>
              <Button
                type="button"
                size="sm"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ requestId: r.id, decision: "approved" })}
              >
                Allow downloads
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ requestId: r.id, decision: "declined" })}
              >
                Decline
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};