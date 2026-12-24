import React from "react";
import { Example, Screens } from "@floot/examples";
import { levels } from "../helpers/educatorBadgeConfig";
import { Avatar, AvatarFallback } from "./Avatar";
import { HomepageLiveSpotlightCard } from "./HomepageLiveSpotlightCard";
import { TeacherBadge, TeacherBadgeAvatar } from "./TeacherBadge";

const row: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: 32, alignItems: "center" };

const liveTest = {
  id: 1,
  slug: "sample",
  title: "RRB NTPC Graduate Level Stage 1 All India Live Mock Test",
  examName: null,
  price: 49,
  enrolledCount: 1240,
  maxSeats: 5000,
  hasPrizes: true,
  totalPrizePool: 50000,
  startTime: new Date(Date.now() + 86400000),
  endTime: new Date(Date.now() + 90000000),
  isLive: false,
  teacherName: "Sample Academy of Competitive Exams",
  teacherSlug: null,
  teacherAvatarUrl: null,
  teacherTagline: null,
  teacherYearsOfExperience: null,
  teacherIsVerified: true,
};

export default function TeacherBadgeExample() {
  return (
    <>
      <h1>Educator badge</h1>
      <Example title="On a photo">
        <div style={row}>
          {levels.map(({ name }) => (
            <span key={name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TeacherBadgeAvatar level={name}>
                <Avatar style={{ width: 34, height: 34 }}><AvatarFallback>SA</AvatarFallback></Avatar>
              </TeacherBadgeAvatar>
              <span>
                <strong style={{ fontSize: 13 }}>Sample Academy</strong>
                <TeacherBadge onAvatar level={name} />
              </span>
            </span>
          ))}
        </div>
      </Example>
      <Example title="On a large photo">
        <div style={row}>
          {levels.map(({ name }) => (
            <TeacherBadgeAvatar key={name} large level={name}>
              <Avatar style={{ width: 80, height: 80 }}><AvatarFallback>SA</AvatarFallback></Avatar>
            </TeacherBadgeAvatar>
          ))}
        </div>
      </Example>
      <Example title="Without a photo">
        <div style={row}>{levels.map(({ name }) => <TeacherBadge key={name} level={name} />)}</div>
      </Example>
      <Example title="On the profile page">
        <div style={row}>{levels.map(({ name }) => <TeacherBadge key={name} profile level={name} />)}</div>
      </Example>
      <Screens title="In a card">
        <Example title="Live test with a prize" backend={{ "teachers/badges_POST": () => Response.json({ "l:1": "Popular" }) }}>
          <HomepageLiveSpotlightCard spotlight={liveTest} />
        </Example>
      </Screens>
    </>
  );
}
