import React, { useMemo } from "react";
import { Button } from "./Button";
import { useDecideDownloadRequest, useTeacherDownloadRequests } from "../helpers/useDownloadRequests";
import type { TeacherDownloadRequest } from "../endpoints/teacher/download-requests_GET.schema";
import styles from "./TeacherDownloadRequests.module.css";

const NAMES_SHOWN = 3;

type NoteRequests = { productId: number; productTitle: string; requests: TeacherDownloadRequest[] };

const groupByNote = (requests: TeacherDownloadRequest[]): NoteRequests[] => {
  const notes = new Map<number, NoteRequests>();
  for (const request of requests) {
    const note = notes.get(request.productId);
    if (note) note.requests.push(request);
    else notes.set(request.productId, { productId: request.productId, productTitle: request.productTitle, requests: [request] });
  }
  return [...notes.values()];
};

const requestedBy = (requests: TeacherDownloadRequest[]): string => {
  if (requests.length === 1) return `Requested by ${requests[0].studentName}`;
  const names = requests.slice(0, NAMES_SHOWN).map((r) => r.studentName).join(", ");
  const hidden = requests.length - NAMES_SHOWN;
  return `Requested by ${requests.length} students: ${names}${hidden > 0 ? ` and ${hidden} more` : ""}`;
};

export const TeacherDownloadRequests: React.FC = () => {
  const { data } = useTeacherDownloadRequests();
  const decide = useDecideDownloadRequest();
  const notes = useMemo(() => groupByNote(data?.requests ?? []), [data]);
  if (notes.length === 0) return null;

  return (
    <section className={styles.panel} aria-labelledby="download-requests-heading">
      <h2 id="download-requests-heading" className={styles.heading}>Download requests</h2>
      <p className={styles.help}>
        Your answer covers everyone who asked for that note, and we email it to them. Allowing turns downloads on for every
        buyer. To turn them off again, edit the note.
      </p>
      <ul className={styles.list}>
        {notes.map((note) => (
          <li key={note.productId} className={styles.row}>
            <div className={styles.info}>
              <span className={styles.product}>{note.productTitle}</span>
              <span className={styles.students}>{requestedBy(note.requests)}</span>
              {note.requests.map(
                (r) =>
                  r.message && (
                    <p key={r.id} className={styles.message}>
                      {note.requests.length > 1 && <strong>{r.studentName}: </strong>}
                      {r.message}
                    </p>
                  )
              )}
            </div>
            <div className={styles.actions}>
              <Button
                type="button"
                size="sm"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ productId: note.productId, decision: "approved" })}
              >
                Allow downloads
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ productId: note.productId, decision: "declined" })}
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