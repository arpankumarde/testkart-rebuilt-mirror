import React from "react";
import superjson from "superjson";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContentVisibilityPanel } from "../components/ContentVisibilityPanel";
import { ShareAssetDialog } from "../components/ShareAssetDialog";
import { TeacherShareDialog } from "../components/TeacherShareDialog";
import type { OutputType as VisibilityStatus } from "../endpoints/teacher/content-visibility/status_GET.schema";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { PUBLIC_PAGE_SHARE_CAMPAIGN } from "./shareLinks";
import { AUTH_QUERY_KEY, AuthProvider } from "./useAuth";

// Radix builds events and abort signals from Node's globals, which jsdom rejects; use jsdom's own.
const realmGlobals = ["Event", "CustomEvent", "FocusEvent", "MouseEvent", "EventTarget", "AbortController", "AbortSignal"] as const;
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

type Store = NonNullable<TeacherStoreOverview["store"]>;

const website = (host: string, state: Store["state"] = "live"): TeacherStoreOverview => ({
  eligible: state !== "plan_ended",
  suggestedName: "",
  store: { handle: "example", host, subdomainEnabled: true, state, nextRenameAt: null },
  domain: null,
});

const noWebsite: TeacherStoreOverview = { eligible: true, suggestedName: "example", store: null, domain: null };

const status: VisibilityStatus = {
  visibility: "public",
  publicationStatus: "published",
  live: true,
  inReview: false,
  publicPath: "/live-test/grand-test-1",
  onWebsite: true,
  publicRequestRejection: null,
};

const show = (ui: React.ReactElement, site: TeacherStoreOverview, options: { manager?: boolean; status?: VisibilityStatus } = {}) => {
  const fetchSpy = spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL) => {
    if (String(input).includes("content-visibility/status")) {
      return new Response(superjson.stringify(options.status ?? status), { status: 200 });
    }
    if (String(input).endsWith("/_api/teacher/store")) return new Response(superjson.stringify(site), { status: 200 });
    return new Response(superjson.stringify({ error: "Not in this test" }), { status: 404 });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(AUTH_QUERY_KEY, {
    user: { id: 1, role: "teacher", teacherRole: options.manager ? "manager" : "owner", displayName: "Teacher" },
  });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>
  );
  return fetchSpy;
};

const dialog = (onWebsite = true) => (
  <TeacherShareDialog
    open
    onOpenChange={() => undefined}
    kind="live-test"
    handle="grand-test-1"
    title="Grand Test 1"
    onWebsite={onWebsite}
  />
);

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

const copyLink = async () => {
  await screen.findByLabelText("Or copy the link");
  await settle();
  const url = new URL((screen.getByLabelText("Or copy the link") as HTMLInputElement).value);
  return url.origin + url.pathname;
};

describe("links a teacher copies from the console", () => {
  afterEach(cleanup);

  it("open on their own domain, in every share button too, without naming Testkart", async () => {
    show(dialog(), website("www.example.in"));
    expect(await copyLink()).toBe("https://www.example.in/test/live/grand-test-1");
    expect(screen.getByRole("link", { name: "Open the public page" }).getAttribute("href")).toBe(
      "https://www.example.in/test/live/grand-test-1"
    );
    const whatsapp = decodeURIComponent(screen.getByRole("link", { name: "WhatsApp" }).getAttribute("href") ?? "");
    expect(whatsapp).toContain("Check out my live test: Grand Test 1 https://www.example.in/test/live/grand-test-1");
    expect(whatsapp).not.toMatch(/testkart/i);
  });

  it("open on the teachapp.in address when there is no domain of their own", async () => {
    show(dialog(), website("example.teachapp.in"));
    expect(await copyLink()).toBe("https://example.teachapp.in/test/live/grand-test-1");
  });

  it("stay on Testkart without a website", async () => {
    show(dialog(), noWebsite);
    expect(await copyLink()).toBe("https://testkart.in/live-test/grand-test-1");
  });

  for (const state of ["off", "suspended", "plan_ended"] as const) {
    it(`stay on Testkart while the website is ${state}`, async () => {
      show(dialog(), website("www.example.in", state));
      expect(await copyLink()).toBe("https://testkart.in/live-test/grand-test-1");
    });
  }

  it("stay on Testkart for an item the website does not open", async () => {
    show(dialog(false), website("www.example.in"));
    expect(await copyLink()).toBe("https://testkart.in/live-test/grand-test-1");
  });

  it("stay on Testkart for a team manager, who may not read the website", async () => {
    const fetchSpy = show(dialog(), website("www.example.in"), { manager: true });
    expect(await copyLink()).toBe("https://testkart.in/live-test/grand-test-1");
    expect(fetchSpy.calls.allArgs().some(([input]) => String(input).endsWith("/_api/teacher/store"))).toBe(false);
  });

  it("use the website in the editor's visibility panel", async () => {
    show(<ContentVisibilityPanel contentType="live_test" contentId={7} />, website("www.example.in"));
    expect(await screen.findByText("https://www.example.in/test/live/grand-test-1")).toBeTruthy();
  });

  it("use the website in the visibility panel for an unlisted item too", async () => {
    show(<ContentVisibilityPanel contentType="live_test" contentId={7} />, website("www.example.in"), {
      status: { ...status, visibility: "unlisted", publicationStatus: "unlisted" },
    });
    expect(await screen.findByText("https://www.example.in/test/live/grand-test-1")).toBeTruthy();
  });

  it("keep the Testkart link in the visibility panel for an item the website does not open", async () => {
    show(<ContentVisibilityPanel contentType="live_test" contentId={7} />, website("www.example.in"), {
      status: { ...status, onWebsite: false },
    });
    expect(await screen.findByText(`${window.location.origin}/live-test/grand-test-1`)).toBeTruthy();
  });
});

describe("links shared from public pages", () => {
  afterEach(cleanup);

  it("stay on Testkart, even for a signed-in teacher with a website", async () => {
    show(
      <ShareAssetDialog
        open
        onOpenChange={() => undefined}
        kind="live-test"
        handle="grand-test-1"
        title="Grand Test 1"
        campaign={PUBLIC_PAGE_SHARE_CAMPAIGN}
      />,
      website("www.example.in")
    );
    expect(await copyLink()).toBe("https://testkart.in/live-test/grand-test-1");
  });
});
