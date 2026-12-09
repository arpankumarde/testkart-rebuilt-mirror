import React from "react";
import superjson from "superjson";
import { render, act, fireEvent, waitFor, cleanup, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { TeacherOnboardingQuiz } from "../components/TeacherOnboardingQuiz";
import { AuthProvider, AUTH_QUERY_KEY } from "./useAuth";

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const until = (condition: () => boolean) =>
  waitFor(
    () => {
      if (!condition()) throw new Error("condition not met yet");
    },
    { timeout: 2000 }
  );

const fakeResponse = (status: number, body: unknown) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers(),
    text: async () => superjson.stringify(body),
    json: async () => JSON.parse(superjson.stringify(body)),
  }) as unknown as Response;

const googleTeacher = {
  id: 9001,
  email: "riya@gmail.com",
  displayName: "Riya Sharma",
  avatarUrl: null,
  role: "teacher",
  teacherRole: "owner",
  bio: null,
  websiteUrl: null,
  socialLinks: {},
  awardsCertificates: [],
  mobileNumber: null,
  mobileVerified: false,
  onboardingCompleted: false,
};

function stubApi(contactStatus: number, contactBody: unknown) {
  const calls: { path: string; body: any }[] = [];
  spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^.*\/_api\//, "");
    const body = init?.body ? superjson.parse(String(init.body)) : undefined;
    calls.push({ path, body });
    if (path === "auth/session") return fakeResponse(200, { user: googleTeacher });
    if (path === "teacher/live-teaching/contact") return fakeResponse(contactStatus, contactBody);
    return fakeResponse(404, { error: "not stubbed" });
  });
  return calls;
}

function renderQuiz() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(AUTH_QUERY_KEY, { user: googleTeacher });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/teacher/onboarding"]}>
          <TeacherOnboardingQuiz />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
  return client;
}

const phoneInput = () => screen.getByPlaceholderText("10-digit mobile number") as HTMLInputElement;
const onOccupationStep = () => screen.queryByText("What best describes you right now?") !== null;

describe("Teacher onboarding saves a missing phone at the first step", () => {
  afterEach(() => {
    cleanup();
  });

  it("saves the number on Continue, before the rest of the quiz", async () => {
    const calls = stubApi(200, { email: "riya@gmail.com", mobileNumber: "9876543210" });
    const client = renderQuiz();
    await flush();
    expect(screen.getByText("How can we reach you?")).toBeTruthy();

    fireEvent.change(phoneInput(), { target: { value: "98765" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await flush();
    expect(calls.some((c) => c.path === "teacher/live-teaching/contact")).toBe(false);
    expect(onOccupationStep()).toBe(false);

    fireEvent.change(phoneInput(), { target: { value: "+91 98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await until(onOccupationStep);

    const saves = calls.filter((c) => c.path === "teacher/live-teaching/contact");
    expect(saves.length).toBe(1);
    expect(saves[0].body.mobileNumber).toBe("9876543210");
    expect(saves[0].body.email).toBeUndefined();
    expect(calls.some((c) => c.path === "teacher/onboarding/complete")).toBe(false);
    expect((client.getQueryData(AUTH_QUERY_KEY) as { user: { mobileNumber: string } }).user.mobileNumber).toBe(
      "9876543210"
    );

    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    await flush();
    expect(phoneInput().disabled).toBe(true);
    expect(screen.getByText(/Saved to your account/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await until(onOccupationStep);
    expect(calls.filter((c) => c.path === "teacher/live-teaching/contact").length).toBe(1);
  });

  it("stays on the contact step when the number is refused", async () => {
    const calls = stubApi(400, { error: "An account with this mobile number already exists." });
    renderQuiz();
    await flush();

    fireEvent.change(phoneInput(), { target: { value: "9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await until(() => calls.some((c) => c.path === "teacher/live-teaching/contact"));
    await flush();
    await flush();
    expect(onOccupationStep()).toBe(false);
    expect(phoneInput().disabled).toBe(false);
  });
});
