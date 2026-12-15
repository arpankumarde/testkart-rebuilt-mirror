import { Example, Screens } from "@floot/examples";
import { useState } from "react";
import { HomepageSearchHero } from "./HomepageSearchHero";
import { LuckyDwarfGame } from "./LuckyDwarfGame";
import { LuckyDwarfGuide } from "./LuckyDwarfGuide";
import { WinterPrincessArt } from "./WinterPrincessArt";
import type { DwarfReward } from "../helpers/luckyDwarfs";
import styles from "./LuckyDwarfGuide.example.module.css";

const reward: DwarfReward = { kind: "flat", value: 200, code: "WINTER-7KQ4MX2P", validTill: "5 January 2027" };

function HeroToGame() {
  const [playing, setPlaying] = useState(false);
  if (playing) {
    const back = () => setPlaying(false);
    return <LuckyDwarfGame signedIn endsLabel="Ends 5 Jan, 11:59 pm" onOpen={async () => reward} onShop={back} onMyCoupons={back} />;
  }
  return (
    <div className={styles.page}>
      <HomepageSearchHero guide={<LuckyDwarfGuide onPlay={() => setPlaying(true)} />} />
      <p className={styles.rest}>The rest of the homepage continues here.</p>
    </div>
  );
}

export default function Showcase() {
  return (
    <>
      <h1>The princess on the homepage</h1>
      <p>
        She walks in across the snow with a dwarf, holds up the golden key and invites the student. Clicking either of
        them, or the speech bubble, opens the game. The homepage shows her only while a lucky dwarf campaign is live.
      </p>

      <Screens title="On the homepage hero">
        <Example title="Walk in and click" description="Click her to open the game">
          <HeroToGame />
        </Example>
      </Screens>

      <h2>The snow princess</h2>
      <Example title="Character" fullBleed>
        <div className={styles.portrait}>
          <WinterPrincessArt />
        </div>
      </Example>
    </>
  );
}
