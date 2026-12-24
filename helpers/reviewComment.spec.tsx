import React from "react";
import superjson from "superjson";
import { render, act, fireEvent, waitFor, cleanup, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ReviewDialog } from "../components/ReviewDialog";
import { LivePackagesPanel } from "../components/LivePackagesPanel";
import { LiveClassroom } from "../components/LiveClassroom";
import { OrganizationProfileView } from "../components/OrganizationProfileView";
import { TestReviews } from "../components/TestReviews";
import { AuthProvider } from "./useAuth";
import { hasReviewComment, isReviewCommentMissing, isReviewCommentRequired } from "./reviewComment";

const LESSON_ID = "3f0c1f4e-8a57-4a4e-9a5e-0d5f6b1c2a11";
const ORG_ID = "7b1d2c3e-1a2b-4c3d-8e4f-5a6b7c8d9e01";
const SPEC_TIMEOUT_MS = 15_000;

// An open dialog has Radix use Node's event classes on jsdom elements, which throws; use jsdom's own.
const realmGlobals = ["Event", "CustomEvent", "FocusEvent", "EventTarget"] as const;
const saved: Partial<Record<(typeof realmGlobals)[number], unknown>> = {};

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  const w = document.defaultView as unknown as Record<string, unknown>;
  for (const name of realmGlobals) {
    saved[name] = g[name];
    g[name] = w[name];
  }
});

afterAll(() => {
  const g = globalThis as Record<string, unknown>;
  for (const name of realmGlobals) g[name] = saved[name];
});

const fakeResponse = (status: number, body: unknown) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers({ "Content-Type": "application/json" }),
    text: async () => superjson.stringify(body),
    json: async () => JSON.parse(superjson.stringify(body)),
  }) as unknown as Response;

const REVIEW_PATHS = ["reviews/submit", "mentorship/review", "organizations/reviews"];

const listedReview = (id: number, reviewerName: string, reviewText: string | null) => ({
  id,
  rating: 4,
  reviewText,
  createdAt: new Date(),
  testItemId: null,
  teacherReply: null,
  teacherRepliedAt: null,
  reviewerName,
  reviewerAvatarUrl: null,
  testItemTitle: null,
});

function stubApi() {
  const sent: { rating: number; reviewText?: string | null }[] = [];
  const reports: Record<string, unknown>[] = [];
  spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^.*\/_api\//, "").split("?")[0];
    if (init?.method === "POST" && REVIEW_PATHS.includes(path)) {
      sent.push(superjson.parse(String(init.body)));
      return fakeResponse(200, { success: true });
    }
    if (path === "content-reports/submit") {
      reports.push(superjson.parse(String(init?.body)));
      return fakeResponse(200, { success: true, reportId: 1, duplicate: false });
    }
    if (path === "reviews/list")
      return fakeResponse(200, {
        reviews: [
          listedReview(11, "Asha", "Clear and close to the real exam"),
          listedReview(12, "Vikram", null),
          listedReview(13, "Meena", "N/A"),
          listedReview(14, "Farhan", "   "),
        ],
      });
    if (path === "auth/session")
      return fakeResponse(200, {
        user: { id: 501, email: "riya@example.com", mobileNumber: "9876543210", displayName: "Riya Sharma", avatarUrl: null, role: "student" },
      });
    if (path === "mentorship/packages/list")
      return fakeResponse(200, {
        balance: 0,
        packages: [],
        trialFollowUps: [
          { bookingId: LESSON_ID, teacherId: 9, teacherSlug: "asha", teacherName: "Asha", teacherAvatarUrl: null, classAt: new Date() },
        ],
      });
    if (path === "mentorship/classroom/details")
      return fakeResponse(200, {
        kind: "booking",
        id: LESSON_ID,
        title: "Trial class",
        teacherId: 9,
        teacherName: "Asha",
        teacherAvatarUrl: null,
        startTime: new Date(Date.now() - 7_200_000),
        durationMinutes: 30,
        status: "completed",
        viewerRole: "learner",
        roster: [],
        materialsCount: 0,
        joinWindow: { isOpen: false, opensAt: new Date(Date.now() - 7_200_000), closesAt: new Date(Date.now() - 3_600_000) },
        videoProvider: "mock",
        trialFollowUp: null,
      });
    if (path === "organizations/reviews")
      return fakeResponse(200, {
        reviews: [],
        totalCount: 0,
        averageRating: null,
        page: 1,
        pageSize: 10,
        hasMore: false,
        myReview: null,
        distribution: [],
      });
    return fakeResponse(404, { error: "Not stubbed" });
  });
  return { sent, reports };
}

function show(ui: React.ReactElement, path = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const until = (condition: () => boolean) =>
  waitFor(
    () => {
      if (!condition()) throw new Error("condition not met yet");
    },
    { timeout: 6000 }
  );

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

const star = (n: number) => screen.getByLabelText(new RegExp(`\\b${n} stars?\\b`));
const comment = () => screen.getByLabelText("Your comment") as HTMLTextAreaElement;
const button = (name: string) => screen.getByText(name, { selector: "button" }) as HTMLButtonElement;
const hint = () => screen.queryByText(/A comment is required/);

async function checkForm(ui: React.ReactElement, submitLabel: string) {
  const { sent } = stubApi();
  show(ui);
  await until(() => screen.queryByLabelText("Your comment") !== null);

  for (const low of [1, 2, 3]) {
    fireEvent.click(star(low));
    expect(hint()).not.toBeNull();
    expect(comment().required).toBe(true);
    expect(comment().placeholder.toLowerCase()).toContain("required");
    expect(button(submitLabel).disabled).toBe(true);
  }

  fireEvent.change(comment(), { target: { value: "   " } });
  expect(button(submitLabel).disabled).toBe(true);
  const form = button(submitLabel).closest("form");
  if (form) fireEvent.submit(form);
  await settle();
  expect(sent.length).toBe(0);

  fireEvent.change(comment(), { target: { value: "" } });
  fireEvent.click(star(4));
  expect(hint()).toBeNull();
  expect(comment().placeholder.toLowerCase()).toContain("optional");
  expect(button(submitLabel).disabled).toBe(false);

  fireEvent.click(star(3));
  fireEvent.change(comment(), { target: { value: " Too fast " } });
  expect(button(submitLabel).disabled).toBe(false);
  fireEvent.click(button(submitLabel));
  await until(() => sent.length === 1);
  expect(sent[0].rating).toBe(3);
  expect(sent[0].reviewText).toBe("Too fast");
  await settle();
}

describe("reviewComment", () => {
  afterEach(() => cleanup());

  it("requires a comment for 1 to 3 stars only", () => {
    expect([0, 1, 2, 3, 4, 5].map(isReviewCommentRequired)).toEqual([false, true, true, true, false, false]);
    expect(isReviewCommentMissing(3, " \n ")).toBe(true);
    expect(isReviewCommentMissing(3, "N/A")).toBe(true);
    expect(isReviewCommentMissing(3, "ok")).toBe(false);
    expect(isReviewCommentMissing(5, "")).toBe(false);
  });

  it("does not count blank text or the app's N/A as a comment", () => {
    expect([null, undefined, "", "  ", "N/A", " n/a "].some(hasReviewComment)).toBe(false);
    expect(hasReviewComment("Good")).toBe(true);
  });

  it("is enforced in the review dialog", async () => {
    await checkForm(<ReviewDialog isOpen onClose={() => {}} mockTestId={7} testPackageTitle="Mock series" />, "Submit Review");
  }, SPEC_TIMEOUT_MS);

  it("is enforced after a live class", async () => {
    await checkForm(<LiveClassroom kind="booking" id={LESSON_ID} />, "Submit review");
  }, SPEC_TIMEOUT_MS);

  it("is enforced on an organisation's page", async () => {
    await checkForm(
      <OrganizationProfileView
        orgSlug="demo"
        tab="reviews"
        data={{
          organization: {
            id: ORG_ID,
            name: "Demo Institute",
            slug: "demo",
            orgType: "coaching",
            description: null,
            logoUrl: null,
            coverImageUrl: null,
            location: null,
            websiteUrl: null,
            phoneNumber: null,
            createdAt: new Date(),
            foundedYear: null,
            instituteSize: null,
            specialties: [],
            socialLinks: null,
            claimStatus: "claimed",
            affiliatedUniversity: null,
          },
          teachers: [],
          catalogue: [],
          posts: [],
          gallery: [],
          followerCount: 0,
          isFollowing: false,
          reviewCount: 0,
          averageRating: null,
        }}
      />,
      "Post review"
    );
  }, SPEC_TIMEOUT_MS);

  it("holds a low trial rating until a comment is written, and saves a high one on tap", async () => {
    const { sent } = stubApi();
    show(<LivePackagesPanel />);
    await until(() => screen.queryByText(/How was your class with Asha/) !== null);

    fireEvent.click(star(2));
    await settle();
    expect(sent.length).toBe(0);
    expect(button("Send rating").disabled).toBe(true);

    fireEvent.change(comment(), { target: { value: "Audio kept dropping" } });
    fireEvent.click(button("Send rating"));
    await until(() => sent.length === 1 && screen.queryByLabelText("Your comment") === null);
    expect(sent[0].rating).toBe(2);
    expect(sent[0].reviewText).toBe("Audio kept dropping");

    fireEvent.click(star(5));
    await until(() => sent.length === 2);
    expect(sent[1].rating).toBe(5);
    await settle();
  }, SPEC_TIMEOUT_MS);

  it("lists only reviews with text, and reports one", async () => {
    window.turnstile = {
      render: (_el, options) => {
        setTimeout(() => act(() => options.callback?.("tok")), 0);
        return "w1";
      },
      reset: () => {},
      remove: () => {},
      getResponse: () => undefined,
    };
    const { reports } = stubApi();
    show(<TestReviews mockTestId={7} rating={4} reviewsCount={4} />, "/mock-test/demo-series");
    await until(() => screen.queryByText("Clear and close to the real exam") !== null);
    for (const name of ["Vikram", "Meena", "Farhan"]) expect(screen.queryByText(name)).toBeNull();
    expect(screen.getByText("4 reviews")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Report the comment by Asha"));
    await until(() => !button("Send report").disabled);
    fireEvent.click(button("Send report"));
    expect(screen.getByRole("alert").textContent).toContain("Choose why");
    expect(reports.length).toBe(0);

    fireEvent.click(screen.getByLabelText("Spam or advertising"));
    fireEvent.click(button("Send report"));
    await until(() => screen.queryByText("Report received") !== null);
    expect(reports.length).toBe(1);
    expect(reports[0].pageUrl).toBe("/mock-test/demo-series");
    expect(reports[0].description).toBe("Reported comment (review #11): Spam or advertising");
    expect(reports[0].selectedText).toBe("Clear and close to the real exam");
    expect(reports[0].email).toBe("riya@example.com");
    expect(reports[0].turnstileToken).toBe("tok");
    expect(Number(reports[0].fillMs)).toBeGreaterThanOrEqual(2500);
    window.turnstile = undefined;
  }, SPEC_TIMEOUT_MS);
});