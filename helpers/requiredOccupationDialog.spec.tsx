import React from "react";
import superjson from "superjson";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, AUTH_QUERY_KEY } from "./useAuth";
import { RequiredOccupationDialog } from "../components/RequiredOccupationDialog";

// A dialog open on mount has Radix dispatch Node's CustomEvent, which jsdom rejects; use jsdom's own.
const realmGlobals = ["Event", "CustomEvent", "FocusEvent"] as const;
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

const renderDialog = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(AUTH_QUERY_KEY, {
    user: { id: 7, role: "teacher", teacherRole: "owner", onboardingCompleted: true, currentOccupation: null },
  });
  render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <RequiredOccupationDialog />
      </AuthProvider>
    </QueryClientProvider>
  );
  return qc;
};

describe("RequiredOccupationDialog", () => {
  it("has no close or skip, only the options, save and log out", () => {
    renderDialog();
    expect(screen.getByText("What best describes you right now?")).toBeTruthy();
    expect(screen.getAllByRole("radio").length).toBe(7);
    expect(screen.queryByText(/Skip/)).toBeNull();
    expect(screen.queryByRole("button", { name: /close/i })).toBeNull();
    expect(screen.getByText("Log out")).toBeTruthy();
  });

  it("does not save without a pick or with Other left blank", () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    renderDialog();
    fireEvent.click(screen.getByText("Save and Continue"));
    expect(screen.getByRole("alert").textContent).toContain("Pick the one");
    fireEvent.click(screen.getByText("Other"));
    fireEvent.click(screen.getByText("Save and Continue"));
    expect(screen.getByRole("alert").textContent).toContain("Tell us what you do");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("saves Other with the typed text and writes it into the session", async () => {
    const fetchSpy = spyOn(globalThis, "fetch").and.callFake(async () =>
      new Response(superjson.stringify({ currentOccupation: "Other: Home tutor" }), { status: 200 })
    );
    const qc = renderDialog();
    fireEvent.click(screen.getByText("Other"));
    fireEvent.change(screen.getByLabelText("What you do"), { target: { value: " Home tutor " } });
    fireEvent.click(screen.getByText("Save and Continue"));
    await waitFor(() => {
      const session = qc.getQueryData<{ user: { currentOccupation: string | null } }>(AUTH_QUERY_KEY);
      if (session?.user.currentOccupation !== "Other: Home tutor") throw new Error("session not updated");
    });
    const [url, init] = fetchSpy.calls.mostRecent().args as [string, RequestInit];
    expect(url).toBe("/_api/teacher/profile/occupation");
    expect(superjson.parse<{ currentOccupation: string }>(init.body as string)).toEqual({
      currentOccupation: "Other: Home tutor",
    });
  });

  it("shows the server error and keeps the dialog open", async () => {
    spyOn(globalThis, "fetch").and.callFake(async () =>
      new Response(superjson.stringify({ error: "Only the account owner can set this." }), { status: 403 })
    );
    renderDialog();
    fireEvent.click(screen.getByText("Freelancer"));
    fireEvent.click(screen.getByText("Save and Continue"));
    await waitFor(() => {
      if (!screen.queryByText("Only the account owner can set this.")) throw new Error("no error yet");
    });
    expect(screen.getByText("What best describes you right now?")).toBeTruthy();
  });
});
