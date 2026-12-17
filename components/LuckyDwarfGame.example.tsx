import { Example, Screens } from "@floot/examples";
import { useState } from "react";
import { DwarfArt } from "./DwarfArt";
import { LuckyDwarfBanner } from "./LuckyDwarfBanner";
import { LuckyDwarfGame } from "./LuckyDwarfGame";
import { DWARF_IDS, DWARFS, type DwarfReward } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfGame.example.module.css";

const ENDS = "Ends 5 Jan, 11:59 pm";
const flat: DwarfReward = { kind: "flat", value: 200, code: "WINTER-7KQ4MX2P", validTill: "5 January 2027" };
const percent: DwarfReward = { kind: "percent", value: 18, code: "WINTER-9TRC5HWA", validTill: "5 January 2027" };
const rare: DwarfReward = {
  kind: "rare",
  title: "The rare winter prize!",
  note: "The Testkart team will contact you on your registered number to arrange it.",
};

const answer = (reward: DwarfReward) => async () => reward;
const held: DwarfReward = { kind: "percent", value: 10, code: null, hold: "unclaimed", minOrder: 99, validTill: "5 January 2027", covers: "test series, courses and study notes" };

function PlayAgain() {
  const rewards = [flat, percent, rare];
  const [round, setRound] = useState(0);
  return (
    <LuckyDwarfGame
      key={round}
      signedIn
      endsLabel={ENDS}
      onOpen={answer(rewards[round % rewards.length])}
      onShop={() => setRound(round + 1)}
      onMyCoupons={() => setRound(round + 1)}
    />
  );
}

export default function Showcase() {
  return (
    <>
      <h1>Pick your lucky dwarf</h1>
      <p>
        The winter gift game. Each student has one golden key, picks one of seven dwarfs and unlocks a single reward. All
        rewards and codes here are samples.
      </p>

      <Screens title="The game">
        <Example title="Play it" description="The buttons on the reward start another sample round">
          <PlayAgain />
        </Example>
        <Example title="Dwarf picked">
          <LuckyDwarfGame signedIn endsLabel={ENDS} initialDwarf="chai" onOpen={answer(flat)} />
        </Example>
        <Example title="Signed out, sign-in first">
          <LuckyDwarfGame signedIn={false} endsLabel={ENDS} initialDwarf="dawn" onOpen={answer(flat)} />
        </Example>
        <Example title="Guest play" description="A signed-out visitor opens the gift and signs in to get the coupon">
          <LuckyDwarfGame signedIn={false} guestPlay endsLabel={ENDS} initialDwarf="tick" onOpen={answer(held)} />
        </Example>
        <Example title="Guest gift on hold">
          <LuckyDwarfGame signedIn={false} guestPlay endsLabel={ENDS} initialDwarf="tick" existingReward={held} onOpen={answer(held)} />
        </Example>
        <Example title="Guest gift refused" description="Signed in to an account that had already opened its gift">
          <LuckyDwarfGame signedIn giftRefused endsLabel={ENDS} initialDwarf="tick" existingReward={flat} onOpen={answer(flat)} />
        </Example>
        <Example title="Came back later" description="A student who has already played sees the same reward">
          <LuckyDwarfGame signedIn endsLabel={ENDS} initialDwarf="atlas" existingReward={flat} onOpen={answer(flat)} />
        </Example>
        <Example title="Rare prize">
          <LuckyDwarfGame signedIn endsLabel={ENDS} initialDwarf="topper" existingReward={rare} onOpen={answer(rare)} />
        </Example>
        <Example title="Connection problem" description="Open the gift to see the message">
          <LuckyDwarfGame signedIn endsLabel={ENDS} initialDwarf="tick" onOpen={() => Promise.reject(new Error("offline"))} />
        </Example>
        <Example title="Campaign over">
          <LuckyDwarfGame signedIn closed endsLabel={ENDS} onOpen={answer(flat)} />
        </Example>
      </Screens>

      <h2>Homepage banner</h2>
      <Example title="Banner" fullBleed>
        <LuckyDwarfBanner endsLabel={ENDS} />
      </Example>

      <h2>The seven dwarfs</h2>
      <Example title="Cast" fullBleed>
        <div className={styles.cast}>
          {DWARF_IDS.map((id) => (
            <figure key={id}>
              <DwarfArt id={id} />
              <figcaption>
                <strong>{DWARFS[id].name}</strong>
                {DWARFS[id].role}
              </figcaption>
            </figure>
          ))}
        </div>
      </Example>
    </>
  );
}
