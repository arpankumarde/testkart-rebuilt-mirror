import React from "react";
import { IsRestoringProvider, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreatorBonusClaimCard } from "./CreatorBonusClaimCard";
import { CREATOR_BONUS_QUERY_KEY } from "../helpers/useCreatorBonus";
import { AuthProvider, AUTH_QUERY_KEY } from "../helpers/useAuth";
import type { OutputType } from "../endpoints/teacher/creator-bonus/check_GET.schema";

const base: Extract<OutputType, { active: true }> = {
  active: true,
  title: "Creator Bonus",
  amount: 100,
  canClaim: false,
  reason: null,
  progress: [
    { label: "tests", have: 10, need: 10 },
    { label: "questions", have: 320, need: 500 },
  ],
  missingDetails: [
    { key: "examNames", label: "Exam" },
    { key: "languages", label: "Language" },
    { key: "description", label: "Short bio" },
  ],
  videos: null,
  minMinutesPerVideo: 10,
  examOptions: [],
};

const client = new QueryClient();
client.setQueryData(AUTH_QUERY_KEY, null);
client.setQueryData([...CREATOR_BONUS_QUERY_KEY, "check", "mock_test", 1], base);
client.setQueryData([...CREATOR_BONUS_QUERY_KEY, "check", "mock_test", 2], { ...base, canClaim: true, missingDetails: [] });
client.setQueryData([...CREATOR_BONUS_QUERY_KEY, "check", "course", 3], {
  ...base,
  progress: [{ label: "videos", have: 10, need: 10 }],
  missingDetails: [
    { key: "cover", label: "Cover image or intro video" },
    { key: "languages", label: "Language" },
  ],
});

const noop = () => {};

export default function Showcase() {
  return (
    <QueryClientProvider client={client}>
      <IsRestoringProvider value={true}>
        <AuthProvider>
          <div style={{ display: "grid", gap: "1.5rem", width: "20rem", padding: "1rem" }}>
            <CreatorBonusClaimCard type="mock_test" id={1} checked={false} onCheckedChange={noop} />
            <CreatorBonusClaimCard type="course" id={3} checked={false} onCheckedChange={noop} onFixDetail={noop} />
            <CreatorBonusClaimCard type="mock_test" id={2} checked={false} onCheckedChange={noop} />
          </div>
        </AuthProvider>
      </IsRestoringProvider>
    </QueryClientProvider>
  );
}