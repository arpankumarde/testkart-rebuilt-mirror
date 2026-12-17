import React from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { IsRestoringProvider, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreatorBonusClaimCard } from "../components/CreatorBonusClaimCard";
import type { OutputType } from "../endpoints/teacher/creator-bonus/check_GET.schema";
import { AuthProvider, AUTH_QUERY_KEY } from "./useAuth";
import { CREATOR_BONUS_QUERY_KEY } from "./useCreatorBonus";
import type { ProductDetailKey } from "./bonusProductDetails";
import type { CampaignContentType } from "./teacherCampaignRules";

const ID = 42;

const creator = (over: Partial<Extract<OutputType, { active: true }>>): OutputType => ({
  active: true,
  title: "Creator Bonus",
  amount: 100,
  canClaim: false,
  reason: null,
  progress: [{ label: "tests", have: 10, need: 10 }],
  missingDetails: [],
  videos: null,
  minMinutesPerVideo: 10,
  examOptions: [],
  ...over,
});

// Marked as restoring, so the seeded answers are used and nothing is fetched.
const mount = (
  type: CampaignContentType,
  data: OutputType,
  props: { checked?: boolean; onFixDetail?: (key: ProductDetailKey) => void } = {}
) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(AUTH_QUERY_KEY, null);
  qc.setQueryData([...CREATOR_BONUS_QUERY_KEY, "check", type, ID], data);
  const onCheckedChange = jasmine.createSpy("onCheckedChange");
  const view = render(
    <QueryClientProvider client={qc}>
      <IsRestoringProvider value={true}>
        <MemoryRouter>
          <AuthProvider>
            <CreatorBonusClaimCard type={type} id={ID} checked={false} onCheckedChange={onCheckedChange} {...props} />
          </AuthProvider>
        </MemoryRouter>
      </IsRestoringProvider>
    </QueryClientProvider>
  );
  return { view, onCheckedChange };
};

describe("CreatorBonusClaimCard product details", () => {
  afterEach(cleanup);

  it("hides the tick box and links each missing detail of a test series to its field", () => {
    const { view } = mount(
      "mock_test",
      creator({ missingDetails: [{ key: "examNames", label: "Exam" }, { key: "description", label: "Short bio" }] })
    );
    expect(view.queryByRole("checkbox")).toBeNull();
    expect(view.getByText("Exam").getAttribute("href")).toBe(`/teacher/create-test/basic-info?testId=${ID}&focus=examNames`);
    expect(view.getByText("Short bio").getAttribute("href")).toBe(
      `/teacher/create-test/basic-info?testId=${ID}&focus=description`
    );
  });

  it("opens a missing course detail on the same page", () => {
    const onFixDetail = jasmine.createSpy("onFixDetail");
    const { view } = mount("course", creator({ missingDetails: [{ key: "languages", label: "Language" }] }), { onFixDetail });
    fireEvent.click(view.getByText("Language"));
    expect(onFixDetail).toHaveBeenCalledOnceWith("languages");
  });

  it("offers the tick box once the details are complete, and leaves a tick alone", () => {
    const { view, onCheckedChange } = mount("mock_test", creator({ canClaim: true }), { checked: true });
    expect(view.queryByRole("checkbox")).not.toBeNull();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("clears a tick when the item stops qualifying", async () => {
    const { onCheckedChange } = mount("mock_test", creator({ missingDetails: [{ key: "title", label: "Title" }] }), {
      checked: true,
    });
    await waitFor(() => expect(onCheckedChange).toHaveBeenCalledWith(false));
  });

  it("links an Exam Bonus note to the missing detail while the Creator Bonus is off", () => {
    const { view } = mount("mock_test", {
      active: false,
      examOptions: [
        {
          campaignId: 9,
          title: "SSC CGL Exam Bonus",
          amount: 100,
          slotsLeft: 3,
          totalSlots: 10,
          endsAt: new Date(),
          canClaim: false,
          reason: "Complete the product details before claiming the bonus. Still needed: short bio.",
          missingDetails: [{ key: "description", label: "Short bio" }],
        },
      ],
    });
    expect(view.queryByRole("checkbox")).toBeNull();
    expect(view.getByText("Complete the details").getAttribute("href")).toContain("focus=description");
  });
});