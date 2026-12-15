import React from "react";
import { useNavigate } from "react-router-dom";
import { LuckyDwarfGame } from "../components/LuckyDwarfGame";
import { LuckyDwarfPlay } from "../components/LuckyDwarfPlay";
import { SEOHead } from "../components/SEOHead";
import { useLuckyDwarfCampaign } from "../helpers/useLuckyDwarf";
import styles from "./lucky-dwarf.module.css";

const neverOpens = () => Promise.reject(new Error("The game is closed."));

const LuckyDwarfPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isPending, isError, userId } = useLuckyDwarfCampaign();
  const view = data?.active;

  return (
    <>
      <SEOHead
        title="Pick Your Lucky Dwarf"
        description="Pick one of seven dwarfs, open a winter gift and get a coupon for test series, courses and study notes on Testkart."
        url="/lucky-dwarf"
        noIndex
      />
      {view ? (
        <LuckyDwarfPlay key={`${view.campaign.slug}-${userId ?? "guest"}`} view={view} userId={userId} />
      ) : isPending ? (
        <div className={styles.loading} role="status">
          <p>Waking up the dwarfs...</p>
        </div>
      ) : (
        <LuckyDwarfGame
          closed
          signedIn={userId !== null}
          endsLabel=""
          onOpen={neverOpens}
          onMyCoupons={() => navigate("/student/coupons")}
          closedNote={
            isError
              ? "We could not reach them. Check your connection and refresh the page."
              : data?.studentsOnly
                ? "This game is for student accounts, so teachers and admins cannot play it."
                : undefined
          }
        />
      )}
    </>
  );
};

export default LuckyDwarfPage;
