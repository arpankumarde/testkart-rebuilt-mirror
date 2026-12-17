import React, { useRef } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogOverlay, DialogPortal } from "./Dialog";
import { DwarfArt } from "./DwarfArt";
import { parseCampaignTerms } from "../helpers/campaignTerms";
import type { DwarfPrize } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfInfoDialog.module.css";

export type LuckyDwarfInfo = "prizes" | "terms";

type Props = {
  /** Which popup is open; null when closed. */
  info: LuckyDwarfInfo | null;
  onClose: () => void;
  prizes: DwarfPrize[];
  terms?: string | null;
};

/** The prize list and the terms of the lucky dwarf game, on a card with a dwarf looking over it. */
export const LuckyDwarfInfoDialog: React.FC<Props> = ({ info, onClose, prizes, terms }) => {
  const parsed = info === "terms" && terms ? parseCampaignTerms(terms) : null;
  // Without a DialogTrigger, Radix does not know which link to give the focus back to.
  const opener = useRef<HTMLElement | null>(null);

  return (
    <Dialog open={info !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPortal>
        <DialogOverlay className={styles.overlay} />
        <DialogPrimitive.Content
          className={styles.content}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement as HTMLElement | null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus({ preventScroll: true });
          }}
        >
          <div className={styles.dwarf}>
            <DwarfArt id={info === "terms" ? "quill" : "chai"} mood="chosen" withGift={false} />
          </div>
          <div className={styles.card}>
            <div className={styles.head}>
              <div>
                <DialogPrimitive.Title className={styles.title}>
                  {info === "terms" ? "Terms and conditions" : "What can I win?"}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className={styles.lead}>
                  {info === "terms" ? parsed?.heading ?? "The rules of the winter gift game." : "Your golden key opens one of these gifts."}
                </DialogPrimitive.Description>
              </div>
              <DialogClose className={styles.close} aria-label="Close">
                <X size={20} aria-hidden="true" />
              </DialogClose>
            </div>

            <div className={styles.body} tabIndex={0} role="group" aria-label={info === "terms" ? "Terms" : "Prizes"}>
              {parsed ? (
                <ol className={styles.terms}>
                  {parsed.blocks.map((block, i) => (
                    <li key={i}>
                      {block.number !== null ? <span className={styles.number}>{block.number}</span> : null}
                      <span>{block.text}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ul className={styles.prizes}>
                  {prizes.map((prize) => (
                    <li key={prize.label}>
                      <strong>{prize.label}</strong>
                      <span>{prize.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={styles.foot}>
              <DialogClose className={styles.done}>Back to the dwarfs</DialogClose>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
};