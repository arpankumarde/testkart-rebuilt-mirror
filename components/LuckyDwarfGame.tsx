import React, { useEffect, useRef, useState } from "react";
import { Clock, Gift, ScrollText, Shuffle } from "lucide-react";
import { DwarfArt } from "./DwarfArt";
import { DwarfGiftArt, GoldenKey } from "./DwarfGiftArt";
import { LuckyDwarfInfoDialog, type LuckyDwarfInfo } from "./LuckyDwarfInfoDialog";
import { LuckyDwarfScene } from "./LuckyDwarfScene";
import { LuckyDwarfTicket } from "./LuckyDwarfTicket";
import { DWARF_IDS, DWARF_PRIZES, DWARFS, type DwarfId, type DwarfPrize, type DwarfReward } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfGame.module.css";

type Stage = "pick" | "unlocking" | "open" | "won";

type Props = {
  signedIn: boolean;
  /** Lets a signed-out visitor open the gift first and sign in afterwards to keep it. */
  guestPlay?: boolean;
  /** The gift this student opened while signed out was refused, as the account already had one. */
  giftRefused?: boolean;
  /** Shown in the clock pill, for example "Ends 5 Jan, 11:59 pm". */
  endsLabel: string;
  /** Asks the server for the visitor's one reward. The pick is passed for the story only. */
  onOpen: (dwarf: DwarfId) => Promise<DwarfReward>;
  onSignIn?: (dwarf: DwarfId) => void;
  onSignUp?: (dwarf: DwarfId) => void;
  onShop?: () => void;
  onMyCoupons?: () => void;
  initialDwarf?: DwarfId;
  /** A reward this visitor already has: the game opens on it. */
  existingReward?: DwarfReward;
  closed?: boolean;
  /** The line under the title while closed. */
  closedNote?: string;
  /** What this campaign can give; the sample list when omitted. */
  prizes?: DwarfPrize[];
  terms?: string | null;
  /** Turns a failed onOpen into the message shown to the student. */
  describeError?: (error: unknown) => string;
};

const OPEN_FAILED = "The gift did not open. If a reward was already recorded for you, trying again brings back the same one.";

const STEPS = ["Pick", "Unlock", "Reward"];
const CONFETTI = ["#F0BC4E", "#B5434F", "#3F8875", "#FFFFFF", "#5480B0", "#C5667F"];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** "Pick your lucky dwarf": one golden key, seven dwarfs, one server-decided reward. */
export const LuckyDwarfGame: React.FC<Props> = ({
  signedIn,
  guestPlay = false,
  giftRefused = false,
  endsLabel,
  onOpen,
  onSignIn,
  onSignUp,
  onShop,
  onMyCoupons,
  initialDwarf,
  existingReward,
  closed = false,
  closedNote = "The winter gift game is not open right now.",
  prizes = DWARF_PRIZES,
  terms,
  describeError,
}) => {
  const [stage, setStage] = useState<Stage>(existingReward ? "won" : "pick");
  const [dwarf, setDwarf] = useState<DwarfId | null>(initialDwarf ?? (existingReward ? "chai" : null));
  const [reward, setReward] = useState<DwarfReward | null>(existingReward ?? null);
  const [hopping, setHopping] = useState<DwarfId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<LuckyDwarfInfo | null>(null);
  const alive = useRef(true);
  const busy = useRef(false);
  const plaque = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const slots = useRef<Partial<Record<DwarfId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (stage === "won" && !existingReward) result.current?.focus({ preventScroll: true });
  }, [stage, existingReward]);

  const choose = (id: DwarfId) => {
    if (busy.current) return;
    setError(null);
    setDwarf(id);
    plaque.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const onKeyDown = (event: React.KeyboardEvent, id: DwarfId) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = DWARF_IDS[(DWARF_IDS.indexOf(id) + step + DWARF_IDS.length) % DWARF_IDS.length];
    choose(next);
    slots.current[next]?.focus();
  };

  const surprise = async () => {
    if (busy.current) return;
    const target = Math.floor(Math.random() * DWARF_IDS.length);
    if (!reducedMotion()) {
      busy.current = true;
      setDwarf(null);
      const hops = DWARF_IDS.length + target;
      for (let i = 0; i <= hops && alive.current; i++) {
        setHopping(DWARF_IDS[i % DWARF_IDS.length]);
        await wait(70 + i * 12);
      }
      busy.current = false;
      if (!alive.current) return;
      setHopping(null);
    }
    choose(DWARF_IDS[target]);
  };

  const canOpen = signedIn || guestPlay;

  const unlock = async () => {
    if (!dwarf || busy.current) return;
    if (!canOpen) {
      onSignIn?.(dwarf);
      return;
    }
    busy.current = true;
    setError(null);
    setStage("unlocking");
    const quick = reducedMotion();
    try {
      const [won] = await Promise.all([onOpen(dwarf), wait(quick ? 400 : 2400)]);
      if (!alive.current) return;
      setReward(won);
      setStage("open");
      await wait(quick ? 200 : 900);
      if (alive.current) setStage("won");
    } catch (cause) {
      if (!alive.current) return;
      setStage("pick");
      setError(describeError ? describeError(cause) : OPEN_FAILED);
    } finally {
      busy.current = false;
    }
  };

  const picking = stage === "pick" || !dwarf;
  const step = picking ? 0 : stage === "won" ? 2 : 1;

  return (
    <section className={styles.game} aria-label="Pick your lucky dwarf">
      <LuckyDwarfScene view={picking ? "village" : "clearing"} />

      <div className={picking ? `${styles.inner} ${styles.innerPick}` : styles.inner}>
        <div className={styles.hud}>
          <div className={styles.keyChip}>
            <GoldenKey className={styles.keyIcon} />
            {closed ? "Game closed" : stage === "won" ? "Key used" : "1 golden key"}
          </div>
          {closed ? null : (
            <ol className={styles.steps} aria-label="Your progress">
              {STEPS.map((label, i) => (
                <li key={label} className={i <= step ? styles.stepLit : styles.step} aria-current={i === step ? "step" : undefined}>
                  <svg viewBox="0 0 24 32" aria-hidden="true" focusable="false">
                    <path d="M7 8A5 6 0 0 1 17 8" fill="none" stroke="currentColor" strokeWidth="2" />
                    <rect x="3" y="7" width="18" height="22" rx="4" fill="currentColor" />
                    <rect x="6.5" y="11" width="11" height="14" rx="2" className={styles.glass} />
                  </svg>
                  {label}
                </li>
              ))}
            </ol>
          )}
          {closed ? null : (
            <div className={styles.clock}>
              <Clock size={16} aria-hidden="true" />
              {endsLabel}
            </div>
          )}
        </div>

        {picking ? (
          <>
            <header className={styles.title}>
              <h1>{closed ? "The dwarfs are fast asleep" : "Pick your lucky dwarf"}</h1>
              <p>{closed ? closedNote : "Seven friends, seven locked gifts, one golden key. Whose gift will you open?"}</p>
            </header>

            <div className={styles.row} role={closed ? undefined : "radiogroup"} aria-label={closed ? undefined : "Choose a dwarf"}>
              {DWARF_IDS.map((id, i) => {
                const chosen = dwarf === id && !closed;
                if (closed) {
                  return (
                    <div key={id} className={styles.slot}>
                      <DwarfArt id={id} mood="asleep" />
                      <span className={styles.name}>{DWARFS[id].name}</span>
                    </div>
                  );
                }
                return (
                  <button
                    key={id}
                    ref={(node) => {
                      slots.current[id] = node;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    tabIndex={chosen || (!dwarf && i === 0) ? 0 : -1}
                    className={[styles.slot, chosen ? styles.slotChosen : "", hopping === id ? styles.slotHop : ""].filter(Boolean).join(" ")}
                    onClick={() => choose(id)}
                    onKeyDown={(event) => onKeyDown(event, id)}
                  >
                    <span className={styles.stageLight} aria-hidden="true" />
                    <DwarfArt id={id} mood={chosen ? "chosen" : "idle"} />
                    <span className={styles.name}>{DWARFS[id].name}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.plaque} ref={plaque}>
              {closed ? (
                <div className={styles.plaqueRow}>
                  <div className={styles.speech}>
                    <p className={styles.line}>Already won a coupon?</p>
                    <p className={styles.role}>It stays in My Coupons until its expiry date.</p>
                  </div>
                  <button type="button" className={styles.cta} onClick={onMyCoupons}>My Coupons</button>
                </div>
              ) : (
                <>
                  <div className={styles.plaqueRow}>
                    <div className={styles.speech} aria-live="polite">
                      {dwarf ? (
                        <>
                          <p className={styles.role}>{DWARFS[dwarf].name}, {DWARFS[dwarf].role.toLowerCase()}</p>
                          <p className={styles.line}>{DWARFS[dwarf].line}</p>
                        </>
                      ) : (
                        <>
                          <p className={styles.line}>Tap a dwarf to say hello</p>
                          <p className={styles.role}>You can switch as often as you like. The key is used only when you open a gift.</p>
                        </>
                      )}
                    </div>
                    {dwarf ? (
                      <button type="button" className={styles.cta} onClick={unlock}>
                        <GoldenKey className={styles.ctaKey} />
                        {canOpen ? "Use my golden key" : "Sign in to use your key"}
                      </button>
                    ) : (
                      <button type="button" className={styles.ghost} onClick={surprise}>
                        <Shuffle size={18} aria-hidden="true" />
                        Surprise me
                      </button>
                    )}
                  </div>
                  {error ? <p className={styles.error} role="alert">{error}</p> : null}
                  <div className={styles.links}>
                    <button type="button" aria-haspopup="dialog" onClick={() => setInfo("prizes")}>
                      <Gift size={16} aria-hidden="true" />
                      What can I win?
                    </button>
                    {terms ? (
                      <button type="button" aria-haspopup="dialog" onClick={() => setInfo("terms")}>
                        <ScrollText size={16} aria-hidden="true" />
                        Terms and conditions
                      </button>
                    ) : null}
                  </div>
                  <p className={styles.fair}>
                    Pick whoever you like: every dwarf has exactly the same chances, and some prizes are rarer than others.
                    {!signedIn && guestPlay ? " You can open your gift now and sign in afterwards to get the coupon." : null}
                  </p>
                  <LuckyDwarfInfoDialog info={info} onClose={() => setInfo(null)} prizes={prizes} terms={terms} />
                </>
              )}
            </div>
          </>
        ) : (
          <div className={stage === "won" ? styles.reveal : styles.opening} ref={result} tabIndex={-1}>
            <div className={styles.show}>
              <div className={styles.showDwarf}>
                <DwarfArt id={dwarf} mood={stage === "unlocking" ? "chosen" : "cheer"} withGift={false} />
              </div>
              <div className={styles.showGift}>
                <DwarfGiftArt dwarf={dwarf} phase={stage === "unlocking" ? "unlocking" : "open"} />
              </div>
            </div>
            {stage === "won" && reward ? (
              <LuckyDwarfTicket
                dwarf={dwarf}
                reward={reward}
                returning={!!existingReward}
                giftRefused={giftRefused}
                onSignIn={() => onSignIn?.(dwarf)}
                onSignUp={() => onSignUp?.(dwarf)}
                onShop={onShop}
                onMyCoupons={onMyCoupons}
              />
            ) : (
              <p className={styles.status} role="status">
                {stage === "unlocking" ? `Turning the key on ${DWARFS[dwarf].name}'s gift...` : "It is open!"}
              </p>
            )}
            {stage !== "unlocking" && !existingReward ? (
              <div className={styles.confetti} aria-hidden="true">
                {Array.from({ length: 36 }, (_, i) => (
                  <span
                    key={i}
                    style={{
                      left: `${(i * 29 + 7) % 100}%`,
                      background: CONFETTI[i % CONFETTI.length],
                      animationDelay: `${(i % 9) * 90}ms`,
                      animationDuration: `${2000 + ((i * 137) % 1100)}ms`,
                      borderRadius: i % 3 === 0 ? "50%" : "2px",
                    }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
};
