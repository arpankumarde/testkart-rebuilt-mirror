import React, { useId, useState } from "react";
import { Check, Copy } from "lucide-react";
import { DWARFS, rewardRule, rewardSaving, rewardTitle, rupees, type DwarfCoupon, type DwarfId, type DwarfReward } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfTicket.module.css";

type Props = {
  dwarf: DwarfId;
  reward: DwarfReward;
  returning?: boolean;
  /** Explains why the gift opened while signed out is not the one shown. */
  giftRefused?: boolean;
  onSignIn?: () => void;
  onSignUp?: () => void;
  onShop?: () => void;
  onMyCoupons?: () => void;
};

/** Why a coupon can no longer be used, or null while it can. */
function spentNote(reward: DwarfCoupon): string | null {
  if (reward.status === "redeemed") return "You have already used this coupon.";
  if (reward.status === "expired") return `This coupon expired on ${reward.validTill}.`;
  if (reward.status === "void") return "This coupon has been withdrawn.";
  return null;
}

/** What stands in for the code of a gift that is on hold. */
function holdNote(reward: DwarfCoupon): string | null {
  const use = `Use it by ${reward.validTill}${reward.covers ? ` on ${reward.covers}` : ""}.`;
  if (reward.hold === "unclaimed") return `Your gift is waiting in this browser. Sign in with a student account to get the code and save it in My Coupons. ${use}`;
  if (reward.hold === "claimed") return "This coupon is saved in the account that claimed it. Sign in to that account to see the code.";
  if (reward.hold === "forfeited") return "The account you signed in to had already opened its one gift, so this coupon was not added to it.";
  return null;
}

/** The won reward as a paper ticket, with a slider that shows what the coupon saves on a cart. */
export const LuckyDwarfTicket: React.FC<Props> = ({ dwarf, reward, returning, giftRefused, onSignIn, onSignUp, onShop, onMyCoupons }) => {
  const [cart, setCart] = useState(500);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const sliderId = useId();
  const { name } = DWARFS[dwarf];

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  };

  const saving = reward.kind === "rare" ? 0 : rewardSaving(reward, cart);
  const spent = reward.kind === "rare" ? null : spentNote(reward);
  const held = reward.kind === "rare" ? null : holdNote(reward);
  const code = reward.kind === "rare" ? null : reward.code;
  const needsSignIn = reward.hold === "unclaimed" || reward.hold === "claimed";

  return (
    <div className={styles.wrap}>
      {giftRefused ? (
        <p className={styles.notice} role="status">
          The gift you opened before signing in could not be added. Each account gets one gift, and you already had the one below.
        </p>
      ) : null}
      <article className={styles.ticket}>
        <div className={reward.kind === "rare" ? `${styles.head} ${styles.gold}` : styles.head}>
          <p className={styles.from}>{returning ? "Your winter gift" : `${name} found you`}</p>
          <h2 className={reward.kind === "rare" ? styles.rareTitle : styles.title}>{rewardTitle(reward)}</h2>
          <p className={styles.rule}>{reward.kind === "rare" ? reward.note : rewardRule(reward)}</p>
        </div>

        {reward.kind === "rare" ? null : (
          <div className={styles.body}>
            {code ? (
              <div className={styles.codeRow}>
                <div>
                  <span className={styles.small}>Coupon code</span>
                  <strong className={styles.code}>{code}</strong>
                </div>
                {spent ? null : (
                  <button type="button" className={styles.copy} onClick={() => copy(code)}>
                    {copied === "done" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                    {copied === "done" ? "Copied" : "Copy"}
                  </button>
                )}
              </div>
            ) : null}
            <p className={held ? styles.held : styles.small} aria-live="polite">
              {copied === "failed"
                ? "Copy did not work. Note the code down instead."
                : (held ?? spent ?? `Saved in My Coupons. Use it by ${reward.validTill}${reward.covers ? ` on ${reward.covers}` : ""}.`)}
            </p>

            {spent || reward.hold === "forfeited" ? null : (
            <div className={styles.calc}>
              <label htmlFor={sliderId}>
                On a cart of <strong>{rupees(cart)}</strong>
              </label>
              <input
                id={sliderId}
                className={styles.slider}
                type="range"
                min={100}
                max={3000}
                step={50}
                value={cart}
                aria-valuetext={`Cart of ${rupees(cart)}, you save ${rupees(saving)}`}
                onChange={(event) => setCart(Number(event.target.value))}
              />
              <div className={styles.sums}>
                <span className={styles.save}>You save {rupees(saving)}</span>
                <span>You pay {rupees(Math.round((cart - saving) * 100) / 100)}</span>
              </div>
            </div>
            )}
          </div>
        )}
      </article>

      {needsSignIn ? (
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onSignIn}>
            {reward.hold === "unclaimed" ? "Sign in to claim" : "Sign in"}
          </button>
          {reward.hold === "unclaimed" ? (
            <button type="button" className={styles.secondary} onClick={onSignUp}>
              Create account
            </button>
          ) : null}
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onShop}>
            {reward.kind === "rare" || spent || reward.hold ? "Keep exploring" : "Use it now"}
          </button>
          {reward.kind === "rare" ? null : (
            <button type="button" className={styles.secondary} onClick={onMyCoupons}>
              My Coupons
            </button>
          )}
        </div>
      )}
    </div>
  );
};
