import React from "react";
import superjson from "superjson";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { AdminSubscriptionRateOverview } from "../components/AdminSubscriptionRateOverview";

describe("admin fee agreement editor", () => {
  const realmGlobals = ["Event", "CustomEvent", "FocusEvent", "MouseEvent", "EventTarget", "AbortController", "AbortSignal"] as const;
  const saved: Record<string, unknown> = {};
  beforeAll(() => {
    const g = globalThis as Record<string, unknown>;
    const w = document.defaultView as unknown as Record<string, unknown>;
    for (const name of realmGlobals) { saved[name] = g[name]; g[name] = w[name]; }
  });
  afterAll(() => { const g = globalThis as Record<string, unknown>; for (const name of realmGlobals) g[name] = saved[name]; });
  afterEach(cleanup);
  const until = async (condition: () => boolean) => {
    const started = Date.now();
    while (!condition()) {
      if (Date.now() - started > 2500) throw new Error("Timed out waiting for editor");
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  };
  it("opens a Free teacher by ID, shows their existing recorded fee, and saves only an agreement record", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const row = {
      teacherId: 42, name: "Example teacher", plan: "Free", endDate: null, catalogVersion: null,
      isTrial: false, trialNote: null, agreement: null,
      rates: { standard: 28, effective: 10, source: "Account agreement", brandedCatalogueRate: null },
    };
    const response = (value: unknown) => new Response(superjson.stringify(value), { status: 200 });
    const fetchSpy = spyOn(globalThis, "fetch").and.callFake(async (input, options) => {
      const url = String(input);
      if (url.includes("rate-overview")) return response({ rows: [row], hasNext: false });
      if (url.endsWith("education-fee-agreement?teacherId=42")) return response({ marketplace: 12, websiteApp: 9, note: "Example",
        expiryMode: "none", expiresAt: null, subscriptionId: null, currentSubscription: null, status: "active" });
      if (url.endsWith("education-fee-agreement") && options?.method === "POST") return response({ ok: true });
      throw new Error("Unexpected request");
    });
    render(<QueryClientProvider client={client}><AdminSubscriptionRateOverview /></QueryClientProvider>);
    await until(() => !!screen.queryByRole("button", { name: "Edit agreement" }));
    expect(screen.getAllByRole("columnheader").map(cell => cell.textContent)).toEqual(["Teacher", "Plan", "Marketplace fee", "Website & app fee", "Agreement validity", ""]);
    fireEvent.click(screen.getByRole("button", { name: "Edit agreement" }));
    await until(() => !!screen.queryByLabelText("Marketplace agreement (%)"));
    expect(screen.getByRole("heading", { name: "Edit fee agreement" })).toBeTruthy();
    const field = screen.getByLabelText("Marketplace agreement (%)") as HTMLInputElement;
    expect(field.value).toBe("12");
    expect(within(screen.getByRole("dialog")).getByText("10%", { selector: "strong" })).toBeTruthy();
    fireEvent.change(field, { target: { value: "13.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save agreement" }));
    const savedRequest = () => fetchSpy.calls.allArgs().find(([url, init]) => String(url).endsWith("education-fee-agreement") && init?.method === "POST");
    await until(() => !!savedRequest());
    expect(superjson.parse(String(savedRequest()?.[1]?.body))).toEqual({ teacherId: 42, marketplace: 13.5, websiteApp: 9, note: "Example",
      expiryMode: "none", endDate: null, subscriptionId: null, subscriptionEndsAt: null, websiteApproved: false, appApproved: false });
    await until(() => !screen.queryByRole("heading", { name: "Edit fee agreement" }));
  });
  it("can record expiry at a Starter teacher's current subscription term", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const endDate = new Date(Date.now() + 86400000 * 30);
    const row = { teacherId: 43, name: "Example Starter", plan: "Starter", endDate, catalogVersion: 2,
      isTrial: false, trialNote: null, agreement: null,
      rates: { standard: 25, effective: 25, source: "Standard", brandedCatalogueRate: null } };
    const response = (value: unknown) => new Response(superjson.stringify(value), { status: 200 });
    const fetchSpy = spyOn(globalThis, "fetch").and.callFake(async (input, options) => {
      const url = String(input);
      if (url.includes("rate-overview")) return response({ rows: [row], hasNext: false });
      if (url.endsWith("education-fee-agreement?teacherId=43")) return response({ marketplace: 12, websiteApp: null, note: "",
        expiryMode: "none", expiresAt: null, subscriptionId: null, currentSubscription: { id: 99, name: "Starter", endDate }, status: "active" });
      if (url.endsWith("education-fee-agreement") && options?.method === "POST") return response({ ok: true });
      throw new Error("Unexpected request");
    });
    render(<QueryClientProvider client={client}><AdminSubscriptionRateOverview /></QueryClientProvider>);
    await until(() => !!screen.queryByRole("button", { name: "Edit agreement" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit agreement" }));
    await until(() => !!screen.queryByLabelText("Agreement duration"));
    fireEvent.change(screen.getByLabelText("Agreement duration"), { target: { value: "subscription" } });
    fireEvent.click(screen.getByLabelText("Approve branded website"));
    fireEvent.click(screen.getByLabelText("Approve branded mobile app"));
    fireEvent.click(screen.getByRole("button", { name: "Save agreement" }));
    const savedRequest = () => fetchSpy.calls.allArgs().find(([url, init]) => String(url).endsWith("education-fee-agreement") && init?.method === "POST");
    await until(() => !!savedRequest());
    expect(superjson.parse(String(savedRequest()?.[1]?.body))).toEqual({ teacherId: 43, marketplace: 12, websiteApp: null, note: "",
      expiryMode: "subscription", endDate: null, subscriptionId: 99, subscriptionEndsAt: endDate.toISOString(), websiteApproved: true, appApproved: true });
    await until(() => !screen.queryByRole("heading", { name: "Edit fee agreement" }));
  });
});