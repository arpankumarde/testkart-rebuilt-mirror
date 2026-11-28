import React, { createRef } from "react";
import superjson from "superjson";
import { render, act, fireEvent, waitFor, cleanup, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TurnstileWidget, TurnstileWidgetHandle } from "../components/TurnstileWidget";
import { MobileOTPLoginForm } from "../components/MobileOTPLoginForm";
import { AuthProvider } from "./useAuth";

type RenderOptions = Parameters<NonNullable<Window["turnstile"]>["render"]>[1];

function installFakeTurnstile() {
  const widgets: RenderOptions[] = [];
  window.turnstile = {
    render: (_el: string | HTMLElement, options: RenderOptions) => {
      widgets.push(options);
      return `w${widgets.length}`;
    },
    reset: () => {},
    remove: () => {},
    getResponse: () => undefined,
  };
  return { last: () => widgets[widgets.length - 1] };
}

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

async function drainLeftoverToken() {
  installFakeTurnstile();
  const ref = createRef<TurnstileWidgetHandle>();
  const view = render(<TurnstileWidget ref={ref} />);
  await flush();
  void ref.current!.getToken();
  await flush();
  view.unmount();
}

const fakeResponse = (status: number, body: unknown) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers(),
    text: async () => superjson.stringify(body),
    json: async () => JSON.parse(superjson.stringify(body)),
  }) as unknown as Response;

const baseUser = {
  id: 501,
  email: null,
  avatarUrl: null,
  role: "student",
  bio: null,
  websiteUrl: null,
  socialLinks: {},
  awardsCertificates: [],
  mobileNumber: "9876543210",
  mobileVerified: true,
};

function stubApi(displayName: string) {
  const calls: { path: string; body: any }[] = [];
  spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const path = url.replace(/^.*\/_api\//, "");
    const body = init?.body ? superjson.parse(String(init.body)) : undefined;
    calls.push({ path, body });
    if (path === "auth/mobile-login/send-otp") return fakeResponse(200, { success: true, message: "sent" });
    if (path === "auth/mobile-login/verify-otp")
      return fakeResponse(200, { user: { ...baseUser, displayName }, token: "tok" });
    if (path === "student/profile/update")
      return fakeResponse(200, { ...baseUser, displayName: (body as { displayName: string }).displayName });
    if (path === "auth/send-email-otp") return fakeResponse(200, { success: true, message: "sent" });
    if (path === "auth/verify-email-otp") return fakeResponse(200, { success: true, message: "verified" });
    return fakeResponse(401, { error: "Not authenticated" });
  });
  return calls;
}

async function signInByOtp() {
  const { last } = installFakeTurnstile();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<MobileOTPLoginForm redirectPath="/portal/7/results" />} />
            <Route path="/portal/7/results" element={<div>RESULTS PAGE</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
  await flush();
  fireEvent.change(screen.getByPlaceholderText("Enter your 10-digit mobile number"), {
    target: { value: "9876543210" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  await flush();
  act(() => last().callback!("t1"));
  await until(() => screen.queryByText(/Enter the 4-digit OTP/) !== null);
  fireEvent.change(screen.getByPlaceholderText("••••"), { target: { value: "1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Log In" }));
}

const onResults = () => screen.queryByText("RESULTS PAGE") !== null;

describe("OTP sign-in asks a new student for their name", () => {
  beforeEach(async () => {
    await drainLeftoverToken();
  });

  afterEach(() => {
    cleanup();
  });

  it("holds a User_ account on the name step until a real name is saved", async () => {
    const calls = stubApi("User_501");
    await signInByOtp();
    await until(() => screen.queryByText("What is your name?") !== null);
    expect(screen.queryByPlaceholderText("Enter your 10-digit mobile number")).toBeNull();
    expect(screen.getByText("(optional)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await flush();
    expect(screen.getByText("Please enter your full name")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText("Enter your full name"), { target: { value: "User 42" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await flush();
    expect(screen.getByText(/Please enter your real name/)).toBeTruthy();
    expect(calls.some((c) => c.path === "student/profile/update")).toBe(false);
    expect(onResults()).toBe(false);

    fireEvent.change(screen.getByPlaceholderText("Enter your full name"), { target: { value: "Riya Sharma" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await until(onResults);
    const update = calls.find((c) => c.path === "student/profile/update");
    expect(update?.body).toEqual({ displayName: "Riya Sharma" });
    expect(calls.some((c) => c.path === "auth/send-email-otp")).toBe(false);
  });

  it("verifies an optional email after the name, and lets it be skipped", async () => {
    const calls = stubApi("User_501");
    await signInByOtp();
    await until(() => screen.queryByText("What is your name?") !== null);

    fireEvent.change(screen.getByPlaceholderText("Enter your full name"), { target: { value: "Riya Sharma" } });
    fireEvent.change(screen.getByPlaceholderText("name@example.com"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await flush();
    expect(screen.getByText("Please enter a valid email address")).toBeTruthy();
    expect(calls.some((c) => c.path === "student/profile/update")).toBe(false);

    fireEvent.change(screen.getByPlaceholderText("name@example.com"), { target: { value: " Riya@Example.com " } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await until(() => screen.queryByText("Confirm your email") !== null);
    expect(calls.find((c) => c.path === "auth/send-email-otp")?.body).toEqual({ email: "riya@example.com" });
    expect(onResults()).toBe(false);

    fireEvent.change(screen.getByPlaceholderText("••••••"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify and Continue" }));
    await until(onResults);
    expect(calls.find((c) => c.path === "auth/verify-email-otp")?.body).toEqual({
      email: "riya@example.com",
      otpCode: "654321",
    });
  });

  it("goes straight through for a student who already has a name", async () => {
    const calls = stubApi("Riya Sharma");
    await signInByOtp();
    await until(onResults);
    expect(calls.some((c) => c.path === "student/profile/update")).toBe(false);
  });
});
