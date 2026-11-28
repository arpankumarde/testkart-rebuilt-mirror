import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { useLocation } from "react-router-dom";
import { useAuth } from "../helpers/useAuth";
import { useTeacherDashboardOverview } from "../helpers/useTeacherDashboardOverview";
import type { TeacherOverviewRange } from "../endpoints/teacher/dashboard/overview_GET.schema";
import { teacherStage } from "../helpers/teacherStage";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { TeacherOverviewGreeting } from "../components/TeacherOverviewGreeting";
import { TeacherOverviewStagePanel } from "../components/TeacherOverviewStagePanel";
import { TeacherOverviewMoneyPanel } from "../components/TeacherOverviewMoneyPanel";
import { TeacherOverviewNeedsYou, needsYouRows } from "../components/TeacherOverviewNeedsYou";
import { TeacherOverviewQuickActions } from "../components/TeacherOverviewQuickActions";
import { TeacherOverviewShelf } from "../components/TeacherOverviewShelf";
import { TeacherOverviewProfileChecklist } from "../components/TeacherOverviewProfileChecklist";
import { TeacherOverviewCreatorBonus } from "../components/TeacherOverviewCreatorBonus";
import { TeacherOverviewTeachAppPromo } from "../components/TeacherOverviewTeachAppPromo";
import { TeacherOverviewEarningsChart } from "../components/TeacherOverviewEarningsChart";
import { TeacherOverviewTopSellers } from "../components/TeacherOverviewTopSellers";
import { TeacherOverviewHelpStrip } from "../components/TeacherOverviewHelpStrip";
import { TeacherOverviewLiveTeaching } from "../components/TeacherOverviewLiveTeaching";
import { TeamStatusBanner } from "../components/TeamStatusBanner";
import { AiConnectorCard, AI_CONNECTOR_ANCHOR } from "../components/AiConnectorCard";
import styles from "./teacher.dashboard.module.css";

// The period always opens on 30 days and is not remembered: a remembered
// range meant someone who once clicked 90 days kept landing on it.
const DEFAULT_RANGE: TeacherOverviewRange = "30d";

const TOP_SELLERS_SHOWN = 3;

const greeting = (name: string) => {
  const first = name.trim().split(/\s+/)[0];
  return first ? `Hi, ${first}` : "Hi there";
};

const PageSkeleton = () => (
  <div className={styles.page} aria-busy="true">
    <Skeleton style={{ height: "2rem", width: "12rem" }} />
    <Skeleton style={{ height: "15rem", width: "100%", borderRadius: "1.5rem" }} />
    <Skeleton style={{ height: "6rem", width: "100%", borderRadius: "1rem" }} />
  </div>
);

/*
 * The teacher's home: one panel with the next step (or this period's money
 * for sellers), then the To do list beside the TeachApp card. With nothing to
 * do, that slot shows live teaching and quick create links instead, and the
 * full-width live teaching block below keeps only booked 1:1 sessions. The AI connector setup
 * is reached from the help strip's "Connect AI apps" pill and from Settings, both
 * of which link here with its anchor, so it renders only then.
 */
const TeacherDashboardPage: React.FC = () => {
  const { authState } = useAuth();
  const location = useLocation();
  const [range, setRange] = useState<TeacherOverviewRange>(DEFAULT_RANGE);
  const enabled = authState.type === "authenticated";
  const { data: raw, isFetching, isError, error, refetch } = useTeacherDashboardOverview(range, enabled, "always");
  // A response cached or served before the stage fields shipped lacks them.
  const data = raw && {
    ...raw,
    lastDraft: raw.lastDraft ?? null,
    inReview: raw.inReview ?? [],
    rejected: raw.rejected ?? [],
    firstContentType: raw.firstContentType ?? "mock_test",
  };

  if (authState.type !== "authenticated") return <PageSkeleton />;

  const user = authState.user;
  const isManager = user.teacherRole === "manager";
  const title = greeting(user.displayName);
  const showAiConnector = location.hash === `#${AI_CONNECTOR_ANCHOR}`;

  const head = (
    <Helmet>
      <title>Overview - Testkart for Teachers</title>
      <meta name="description" content="Your next step, your content and your earnings on Testkart." />
    </Helmet>
  );

  if (!data) {
    if (!isError) return <PageSkeleton />;
    return (
      <div className={styles.page}>
        {head}
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.error} role="alert">
          <p className={styles.errorText}>
            Could not load. {error instanceof Error ? error.message : "Check your connection."}
          </p>
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const stage = teacherStage(data);
  const selling = stage === "selling";
  const todoProps = {
    attention: data.attention,
    availableBalance: data.totals.availableBalance,
    rejected: data.rejected,
    skipFirstRejected: stage === "review",
    hideReviewCounts: stage === "review",
    hideBank: true,
  };
  const todo = needsYouRows(todoProps);
  const hasTodo = todo.sentBack.length + todo.tiles.length > 0;

  return (
    <>
      {head}
      <div className={`${styles.page} ${isFetching ? styles.busy : ""}`} aria-busy={isFetching}>
        <TeacherOverviewGreeting
          name={user.displayName}
          avatarUrl={user.avatarUrl ?? null}
          profileSlug={isManager ? null : user.slug ?? null}
        />

        <div className={styles.main}>
          <TeamStatusBanner />

          {selling ? (
            <TeacherOverviewMoneyPanel
              data={data}
              range={range}
              onRangeChange={setRange}
              onRefresh={() => refetch()}
              refreshing={isFetching}
            />
          ) : (
            <TeacherOverviewStagePanel stage={stage} data={data} profileSlug={isManager ? null : user.slug ?? null} />
          )}

          <div className={`${styles.todoRow} ${isManager ? styles.todoRowSingle : ""}`}>
            {hasTodo ? (
              <TeacherOverviewNeedsYou {...todoProps} />
            ) : (
              <TeacherOverviewQuickActions isOwner={!isManager} />
            )}
            {!isManager && <TeacherOverviewTeachAppPromo />}
          </div>

          <TeacherOverviewLiveTeaching isOwner={!isManager} sessionsOnly={!hasTodo} />

          {selling && (
            <div className={styles.splitRow}>
              <TeacherOverviewEarningsChart daily={data.daily} days={data.days} isLoading={isFetching} />
              <TeacherOverviewTopSellers
                sellers={data.topSellers.slice(0, TOP_SELLERS_SHOWN)}
                days={data.days}
                isLoading={isFetching}
                showEarnings={!isManager}
              />
            </div>
          )}

          {stage !== "start" && <TeacherOverviewShelf totals={data.totals} />}

          <TeacherOverviewCreatorBonus />

          <TeacherOverviewProfileChecklist user={user} />

          {showAiConnector && <AiConnectorCard audience="teacher" />}

          <TeacherOverviewHelpStrip />
        </div>
      </div>
    </>
  );
};

export default TeacherDashboardPage;
