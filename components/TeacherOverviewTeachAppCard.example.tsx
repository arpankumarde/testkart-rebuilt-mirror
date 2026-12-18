import React from "react";
import { Example, Screens } from "@floot/examples";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { teacherConsoleClass } from "./TeacherConsoleTheme";
import { TeacherOverviewTeachAppCard, TeacherOverviewTeachAppCardView } from "./TeacherOverviewTeachAppCard";

const live: TeacherStoreOverview = {
  eligible: true,
  suggestedName: "",
  store: { handle: "rao-classes", host: "rao-classes.teachapp.in", subdomainEnabled: true, state: "live", nextRenameAt: null },
  domain: null,
};

const domain: NonNullable<TeacherStoreOverview["domain"]> = {
  domain: "raoclasses.com",
  target: "s1-abc123.teachapp.in",
  status: "connected",
  down: false,
  problem: null,
  checkedAt: null,
};

const withState = (state: NonNullable<TeacherStoreOverview["store"]>["state"]): TeacherStoreOverview => ({
  ...live,
  eligible: state !== "plan_ended",
  store: { ...live.store!, state },
});

const CASES: { title: string; data: TeacherStoreOverview }[] = [
  { title: "No website, plan without one", data: { ...live, eligible: false, store: null } },
  { title: "No website yet, plan includes one", data: { ...live, store: null } },
  { title: "Live, no domain", data: live },
  { title: "Live, domain setup unfinished", data: { ...live, domain: { ...domain, status: "pending" } } },
  { title: "Live, domain connected", data: { ...live, store: { ...live.store!, host: "www.raoclasses.com" }, domain } },
  { title: "Live, domain not working", data: { ...live, domain: { ...domain, down: true } } },
  { title: "Switched off", data: withState("off") },
  { title: "Plan ended", data: withState("plan_ended") },
  { title: "Suspended", data: withState("suspended") },
];

export default function Showcase() {
  return (
    <>
      <h1>TeacherOverviewTeachAppCard</h1>
      <p>The TeachApp slot on the teacher Overview, for each state of the teacher's website.</p>
      {CASES.map(({ title, data }) => (
        <Example key={title} title={title}>
          <div className={teacherConsoleClass}>
            <TeacherOverviewTeachAppCardView data={data} />
          </div>
        </Example>
      ))}
      <Screens title="From the server">
        <Example title="Loaded from the server" backend={{ "teacher/store_GET": () => live }}>
          <div className={teacherConsoleClass}>
            <TeacherOverviewTeachAppCard />
          </div>
        </Example>
        <Example
          title="Could not load"
          backend={{
            "teacher/store_GET": () => {
              throw new Error("Something went wrong. Please try again.");
            },
          }}
        >
          <div className={teacherConsoleClass}>
            <TeacherOverviewTeachAppCard />
          </div>
        </Example>
      </Screens>
    </>
  );
}