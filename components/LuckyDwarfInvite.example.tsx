import { useEffect, useState } from "react";
import { delayed, Example, httpError, Screens } from "@floot/examples";
import { HomepageSearchHero } from "./HomepageSearchHero";
import { LuckyDwarfGuide } from "./LuckyDwarfGuide";
import { LuckyDwarfInvite } from "./LuckyDwarfInvite";
import { LuckyDwarfPeekView } from "./LuckyDwarfPeek";
import { LuckyDwarfSectionPeekView, sectionPeekHost } from "./LuckyDwarfSectionPeek";
import { LuckyDwarfPlay } from "./LuckyDwarfPlay";
import { useAuth } from "../helpers/useAuth";
import { openedGreeting } from "../helpers/luckyDwarfs";
import { useLuckyDwarfCampaign } from "../helpers/useLuckyDwarf";
import { activeDwarf, dwarfGuest, dwarfOpened, dwarfSoldOut, dwarfStudent, flatGift, rareGift, studentSession, uncouponedGift } from "../helpers/luckyDwarfExampleData";

function Hero({ live = true }: { live?: boolean }) {
  return <HomepageSearchHero guide={<LuckyDwarfInvite live={live} />} />;
}

/** The homepage data says the campaign is live, then a refetch returns a copy from before it started. */
function HeroWithOlderData() {
  const [live, setLive] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setLive(false), 3000);
    return () => window.clearTimeout(timer);
  }, []);
  return <Hero live={live} />;
}

function Play() {
  const { data, userId } = useLuckyDwarfCampaign();
  const { authState } = useAuth();
  return data?.active ? <LuckyDwarfPlay key={userId ?? "guest"} view={data.active} userId={userId} /> : <p>Loading (session: {authState.type})</p>;
}

const guest = { "auth/session_GET": httpError(401) };
const student = { "auth/session_GET": studentSession };
const won = { spin: flatGift(), alreadySpun: false, message: null };

export default function Showcase() {
  return (
    <>
      <h1>The lucky dwarf campaign, connected</h1>
      <p>The homepage invitation and the game page as each visitor sees them while a campaign is live. All data here is sample data.</p>

      <Screens title="Homepage">
        <Example title="Home, guest" backend={{ ...guest, "spin-win/active_GET": activeDwarf(dwarfGuest) }}>
          <Hero />
        </Example>
        <Example title="Home, gift opened" description="She points to the coupon" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfOpened(flatGift())) }}>
          <Hero />
        </Example>
        <Example title="Home, guest gift opened" description="She asks them to sign in for it">
          <HomepageSearchHero
            guide={<LuckyDwarfGuide greeting={openedGreeting(uncouponedGift, dwarfGuest.campaign, false) ?? undefined} onPlay={() => {}} />}
          />
        </Example>
        <Example title="Home, admin browser, logged out" backend={{ ...guest, "spin-win/active_GET": delayed(1500, () => ({ active: null, studentsOnly: true })) }}>
          <Hero />
        </Example>
        <Example title="Home, older data arrives" backend={{ ...guest, "spin-win/active_GET": activeDwarf(dwarfGuest) }}>
          <HeroWithOlderData />
        </Example>
        <Example title="Home, no campaign">
          <Hero live={false} />
        </Example>
      </Screens>

      <Screens title="Other pages">
        <Example title="Peeking from the right">
          <LuckyDwarfPeekView side="right" greet onPlay={() => {}} />
        </Example>
        <Example title="Peeking from the left">
          <LuckyDwarfPeekView side="left" greet onPlay={() => {}} />
        </Example>
        <Example title="Peeking from the bottom">
          <LuckyDwarfPeekView side="bottom" greet onPlay={() => {}} />
        </Example>
        <Example title="Peeking, bubble closed">
          <LuckyDwarfPeekView side="right" greet={false} onPlay={() => {}} />
        </Example>
        <Example title="Behind the footer">
          <div style={{ padding: "10rem 1rem 1rem" }}>
            <div className={sectionPeekHost} style={{ height: "12rem", background: "hsl(220 7% 15%)", borderRadius: "2rem" }}>
              <LuckyDwarfSectionPeekView id="atlas" spot="footer" onPlay={() => {}} />
            </div>
          </div>
        </Example>
      </Screens>

      <Screens title="Game">
        <Example title="Game, guest" backend={{ ...guest, "spin-win/active_GET": activeDwarf(dwarfGuest) }}>
          <Play />
        </Example>
        <Example title="Game, student wins" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfStudent), "spin-win/spin_POST": delayed(400, won) }}>
          <Play />
        </Example>
        <Example
          title="Game, coupon issued on retry"
          description="The gift was recorded but its coupon was not, so it is claimed now"
          backend={{
            ...student,
            "spin-win/active_GET": activeDwarf(dwarfOpened(uncouponedGift)),
            "spin-win/spin_POST": { ...won, spin: uncouponedGift, alreadySpun: true },
            "spin-win/claim_POST": { spin: flatGift(), forfeited: false, message: null },
          }}
        >
          <Play />
        </Example>
        <Example title="Game, already opened" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfOpened(flatGift())) }}>
          <Play />
        </Example>
        <Example title="Game, coupon used" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfOpened(flatGift("redeemed"))) }}>
          <Play />
        </Example>
        <Example title="Game, rare prize" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfOpened(rareGift)) }}>
          <Play />
        </Example>
        <Example title="Game, gifts run out" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfSoldOut) }}>
          <Play />
        </Example>
        <Example title="Game, server error" backend={{ ...student, "spin-win/active_GET": activeDwarf(dwarfStudent), "spin-win/spin_POST": httpError(500) }}>
          <Play />
        </Example>
      </Screens>
    </>
  );
}
