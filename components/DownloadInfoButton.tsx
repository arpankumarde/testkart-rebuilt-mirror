import React, { useState } from "react";
import { CircleHelp } from "lucide-react";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { Textarea } from "./Textarea";
import { useSendDownloadRequest } from "../helpers/useDownloadRequests";
import type { DownloadRequestStatus } from "../helpers/downloadRequests";
import styles from "./DownloadInfoButton.module.css";

interface DownloadInfoButtonProps {
  productId: number;
  status: DownloadRequestStatus | null;
  teacherName: string;
  className?: string;
}

/** A small help icon: explains why downloads are off and lets a buyer ask the teacher to turn them on. */
export const DownloadInfoButton: React.FC<DownloadInfoButtonProps> = ({ productId, status, teacherName, className }) => {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const send = useSendDownloadRequest();
  const pending = status === "pending";

  return (
    <>
      <button
        type="button"
        className={`${styles.trigger} ${className ?? ""}`}
        onClick={() => setOpen(true)}
        aria-label="Why can't I download this?"
        title="Why can't I download this?"
      >
        <CircleHelp size={14} />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Why can't I download this?</DialogTitle>
            <DialogDescription>
              {teacherName} has turned off downloads for this note, usually to protect their work. You can read every
              file here on Testkart, anytime.
            </DialogDescription>
          </DialogHeader>
          {pending ? (
            <p className={styles.note} role="status">
              Your request is with {teacherName}. If they allow it, downloads turn on for everyone who bought this note.
            </p>
          ) : (
            <>
              <p className={styles.note}>
                Need a copy? Ask {teacherName}. If they agree, downloads turn on for this note for every buyer, so
                nobody else has to ask.
                {status === "declined" ? " Your last request was declined." : ""}
              </p>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={500}
                placeholder="Why do you need a copy? (optional)"
                aria-label="Message to your teacher"
              />
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {pending ? "Close" : "Cancel"}
            </Button>
            {!pending && (
              <Button
                type="button"
                disabled={send.isPending}
                onClick={() =>
                  send.mutate({ productId, message: message.trim() || undefined }, { onSuccess: () => setOpen(false) })
                }
              >
                {send.isPending ? "Sending..." : "Request download"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};