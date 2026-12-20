import React, { createRef } from "react";
import superjson from "superjson";
import { render, act, fireEvent, waitFor, cleanup, configure, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CartPage from "../pages/cart";
import { BundleDetailsView } from "../components/BundleDetailsView";
import { CheckoutSignInProvider } from "../components/CheckoutSignIn";
import { GuestCartSync } from "../components/GuestCartSync";
import { PurchaseDetailsGateProvider } from "../components/PurchaseDetailsGate";
import { StudentNameGate } from "../components/StudentNameGate";
import { TurnstileWidget, TurnstileWidgetHandle } from "../components/TurnstileWidget";
import { AuthProvider } from "./useAuth";
import { readGuestCart, writeGuestCart } from "./guestCart";
import type { CartItem } from "../endpoints/cart/items_GET.schema";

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

const until = (condition: () => boolean, what: string) =>
  waitFor(
    () => {
      if (!condition()) throw new Error(`not yet: ${what}`);
    },
    { timeout: 1500 }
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

const respond = (status: number, body: unknown) =>
  ({
    ok: status < 400,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => superjson.stringify(body),
    json: async () => JSON.parse(superjson.stringify(body)),
  }) as unknown as Response;

const PRICE = 400;
const OFF = 100;

const item = (id: number, cartItemId: number): CartItem => ({
  type: "test",
  cartItemId,
  mockTestId: id,
  slug: `test-${id}`,
  title: `Test Series ${id}`,
  price: PRICE,
  discountPrice: null,
  thumbnailUrl: null,
  creatorName: "Asha",
  accessPlanId: null,
  accessMonths: null,
  plans: [],
  renewsUntil: null,
});

const quoteFor = (ids: number[], withCoupon: boolean, chosenError: string | null = null) => ({
  subtotal: PRICE * ids.length,
  lines: ids.map((id, i) => ({
    kind: "test",
    id,
    price: PRICE,
    autoDiscount: 0,
    autoCode: null,
    priceAfterTeacher: PRICE,
    chosenDiscount: withCoupon && i === 0 ? OFF : 0,
  })),
  autoOffers: [],
  teacherDiscount: 0,
  chosen: withCoupon
    ? { promoCodeId: 7, code: "SAVE100", source: "teacher", discountAmount: OFF, eligibleItems: [], replacesAutoOn: [], replacesAutoOnItems: [] }
    : null,
  chosenError,
  discountAmount: withCoupon ? OFF : 0,
  payable: PRICE * ids.length - (withCoupon ? OFF : 0),
  coupons: [],
});

type Account = {
  displayName: string;
  state: string | null;
  role?: "student" | "teacher";
  cart?: number[];
  owns?: number[];
  couponUsed?: boolean;
  ownsBundle?: boolean;
};

const BUNDLE_PRICE = 500;

const bundle = (isEnrolled: boolean) => ({
  id: 77,
  slug: "combo",
  title: "Combo Bundle",
  description: "<p>Everything</p>",
  price: BUNDLE_PRICE,
  originalPrice: BUNDLE_PRICE,
  discountPercentage: null,
  thumbnailUrl: null,
  introVideoUrl: null,
  teacher: { id: 3, displayName: "Asha", profilePicture: null, isVerified: false, slug: "asha" },
  items: [],
  isEnrolled,
  disclaimer: "",
  seo: { indexable: true, qualityScore: 80, robots: "index,follow" },
});

/** A small Testkart: one account, reachable by OTP, with its own cart. */
function fakeServer(account: Account) {
  const user = {
    id: 501,
    email: null,
    avatarUrl: null,
    role: account.role ?? "student",
    bio: null,
    websiteUrl: null,
    socialLinks: {},
    awardsCertificates: [],
    mobileNumber: "9876543210",
    mobileVerified: true,
    displayName: account.displayName,
  };
  let signedIn = false;
  let state = account.state;
  const cart = [...(account.cart ?? [])];
  const calls: { path: string; body: any; signedIn: boolean }[] = [];

  spyOn(globalThis, "fetch").and.callFake(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^.*\/_api\//, "").replace(/\?.*$/, "");
    let body: any;
    try {
      body = init?.body ? superjson.parse(String(init.body)) : undefined;
    } catch {
      body = undefined;
    }
    calls.push({ path, body, signedIn });
    const wantsCoupon = body?.promoCodeId === 7 || body?.code === "SAVE100";

    if (path === "cart/guest") {
      const ids = body.items.map((i: { id: number }) => i.id);
      const chosenError = body.code && !wantsCoupon ? "Invalid promo code." : null;
      return respond(200, {
        items: ids.map((id: number) => item(id, -id * 3)),
        autoCoupon: null,
        autoCoupons: [],
        quote: quoteFor(ids, wantsCoupon, chosenError),
        unavailable: [],
      });
    }
    if (path === "bundles/details") return respond(200, bundle(signedIn && !!account.ownsBundle));
    if (path === "access-plans/item") return respond(200, { plans: [], access: { owned: false, expiresAt: null } });
    if (path === "promo-codes/validate") {
      return respond(
        200,
        signedIn && account.couponUsed
          ? { valid: false, message: "You have already used this promo code." }
          : { valid: true, message: "Promo code applied successfully!", discountAmount: OFF, promoCodeId: 7, eligibleItemIds: [77], ineligibleItemIds: [] }
      );
    }
    if (path === "auth/mobile-login/send-otp") return respond(200, { success: true, message: "sent" });
    if (path === "auth/mobile-login/verify-otp") {
      signedIn = true;
      return respond(200, { user: { ...user }, token: "tok" });
    }
    if (!signedIn) return respond(401, { error: "Not authenticated" });

    if (path === "auth/session") return respond(200, { user: { ...user } });
    if (path === "cart/add") {
      if (account.owns?.includes(body.mockTestId)) return respond(400, { error: "You already own this test series." });
      if (!cart.includes(body.mockTestId)) cart.unshift(body.mockTestId);
      return respond(200, { message: "Item added to cart successfully." });
    }
    if (path === "cart/items") return respond(200, { items: cart.map((id) => item(id, id)), autoCoupon: null, autoCoupons: [] });
    if (path === "cart/quote") {
      const refused = wantsCoupon && account.couponUsed ? "You have already used this promo code the maximum number of times." : null;
      return respond(200, quoteFor(cart, wantsCoupon && !refused, refused));
    }
    if (path === "account/billing-details") return respond(200, { billingDetails: state ? { state } : null });
    if (path === "account/billing-state") {
      state = body.state;
      return respond(200, { billingDetails: { state } });
    }
    if (path === "student/profile/update") {
      user.displayName = body.displayName;
      return respond(200, { ...user });
    }
    return respond(404, { error: "Not part of this test" });
  });
  return { calls, called: (path: string) => calls.filter((c) => c.path === path), cart };
}

function openSite(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 1 } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <GuestCartSync />
          <StudentNameGate />
          <PurchaseDetailsGateProvider>
            <CheckoutSignInProvider>
              <Routes>
                <Route path="/cart" element={<CartPage />} />
                <Route path="/bundles/combo" element={<BundleDetailsView slug="combo" />} />
                <Route path="*" element={<div>ANOTHER PAGE</div>} />
              </Routes>
            </CheckoutSignInProvider>
          </PurchaseDetailsGateProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

async function openCart(ids: number[]) {
  writeGuestCart(ids.map((id) => ({ kind: "test" as const, id, accessPlanId: null, addedAt: Date.now() })));
  openSite("/cart");
  await until(() => screen.queryByText("Shopping Cart") !== null && payButton() !== undefined, "the visitor's cart");
}

const buyButton = () =>
  screen.queryAllByRole("button", { name: "Buy Now" }).find((b) => !(b as HTMLButtonElement).disabled);

async function openBundleWithCoupon() {
  openSite("/bundles/combo");
  await until(() => buyButton() !== undefined, "the bundle page");
  fireEvent.change(screen.getByPlaceholderText("Enter Promo Code"), { target: { value: "SAVE100" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await until(() => screen.queryAllByText(/₹400/).length > 0, "the discounted bundle price");
}

const payButton = () =>
  screen.queryAllByRole("button", { name: /Proceed to Pay/ }).find((b) => !(b as HTMLButtonElement).disabled);
const popup = () => screen.queryByRole("dialog");
const paymentFrame = () => document.querySelector<HTMLIFrameElement>('iframe[title="Secure payment"]');

async function applyCoupon(code: string) {
  fireEvent.click(screen.getByRole("button", { name: "Have a coupon?" }));
  fireEvent.change(screen.getByPlaceholderText("Enter Promo Code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await flush();
}

/** Tells the page the payment window was closed, which also lets the next test open one. */
async function closePayment() {
  const frame = paymentFrame();
  if (!frame) return;
  await act(async () => {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: window.location.origin,
        source: frame.contentWindow,
        data: { type: "testkart-cashfree", status: "closed", message: "The payment was not completed." },
      })
    );
  });
}

async function signInFromPopup(pay = payButton) {
  const { last } = installFakeTurnstile();
  fireEvent.click(pay()!);
  await until(() => screen.queryByText("Verify to continue to payment") !== null, "the OTP popup");
  fireEvent.change(screen.getByPlaceholderText("Enter your 10-digit mobile number"), { target: { value: "9876543210" } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  await flush();
  act(() => last().callback!("t1"));
  await until(() => screen.queryByText(/Enter the 4-digit OTP/) !== null, "the OTP box");
  fireEvent.change(screen.getByPlaceholderText("••••"), { target: { value: "1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and continue" }));
}

describe("paying without signing in first", () => {
  // Radix dialogs need jsdom's own event classes; under this runner the globals are Node's.
  const realmGlobals = ["Event", "CustomEvent", "FocusEvent", "MouseEvent", "MessageEvent", "EventTarget", "AbortController", "AbortSignal"];
  const saved: Record<string, unknown> = {};
  beforeAll(() => {
    configure({ getElementError: (message) => new Error(message?.split("\n")[0]) });
    class NoObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const g = globalThis as Record<string, unknown>;
    for (const name of ["IntersectionObserver", "ResizeObserver"]) g[name] ??= NoObserver;
    const w = document.defaultView as unknown as Record<string, unknown>;
    for (const name of realmGlobals) {
      saved[name] = g[name];
      g[name] = w[name];
    }
    window.scrollTo = () => {};
  });
  afterAll(() => {
    const g = globalThis as Record<string, unknown>;
    for (const name of realmGlobals) g[name] = saved[name];
  });
  beforeEach(async () => {
    await drainLeftoverToken();
  });
  afterEach(async () => {
    await closePayment();
    cleanup();
    writeGuestCart([]);
  });

  it("prices a promo code for a visitor and calls no signed-in endpoint", async () => {
    const server = fakeServer({ displayName: "Riya Sharma", state: "Delhi" });
    await openCart([1]);
    await applyCoupon("WRONG");
    await until(() => screen.queryByText("Invalid promo code.") !== null, "the wrong-code message");
    fireEvent.change(screen.getByPlaceholderText("Enter Promo Code"), { target: { value: "SAVE100" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await until(() => screen.queryAllByText(/₹300/).length > 0, "the discounted total");
    const signedInOnly = ["cart/items", "cart/quote", "cart/add", "student/wallet/balance", "account/billing-details"];
    expect(server.calls.filter((c) => signedInOnly.includes(c.path))).toEqual([]);
    expect(popup()).toBeNull();
  });

  it("takes an existing student with a name and state straight to payment, coupon included", async () => {
    const server = fakeServer({ displayName: "Riya Sharma", state: "Delhi" });
    await openCart([1]);
    await applyCoupon("SAVE100");
    await until(() => screen.queryAllByText(/₹300/).length > 0, "the discounted total");

    await signInFromPopup();
    await until(() => paymentFrame() !== null, "the payment window");
    expect(paymentFrame()!.src).toContain("payment/payu/redirect");
    expect(new URL(paymentFrame()!.src).searchParams.get("promoCodeId")).toBe("7");
    expect(popup()).toBeNull();
    expect(server.called("cart/add").map((c) => c.body.mockTestId)).toEqual([1]);
    expect(server.called("student/profile/update")).toEqual([]);
    expect(readGuestCart()).toEqual([]);
  });

  it("asks a new student for name and state in one popup, both required, before payment", async () => {
    const server = fakeServer({ displayName: "User_501", state: null });
    await openCart([1]);
    await signInFromPopup();
    await until(() => screen.queryByText("Add your name and state") !== null, "the name and state popup");
    expect(screen.queryByText("What is your name?")).toBeNull();
    expect(screen.queryAllByRole("dialog").length).toBe(1);

    fireEvent.click(within(popup()!).getByRole("button", { name: "Continue to payment" }));
    await flush();
    expect(screen.getByText("Please enter your full name")).toBeTruthy();
    expect(screen.getByText("Please select your state.")).toBeTruthy();
    expect(paymentFrame()).toBeNull();
    expect(server.called("account/billing-state")).toEqual([]);

    fireEvent.change(screen.getByPlaceholderText("Enter your full name"), { target: { value: "Riya Sharma" } });
    fireEvent.change(popup()!.querySelector("form select")!, { target: { value: "Delhi" } });
    fireEvent.click(within(popup()!).getByRole("button", { name: "Continue to payment" }));
    await until(() => paymentFrame() !== null, "the payment window");
    expect(server.called("student/profile/update").map((c) => c.body.displayName)).toEqual(["Riya Sharma"]);
    expect(server.called("account/billing-state").map((c) => c.body.state)).toEqual(["Delhi"]);
    expect(server.cart).toEqual([1]);
  });

  it("does not pay when the new student closes the name and state popup", async () => {
    const server = fakeServer({ displayName: "Riya Sharma", state: null });
    await openCart([1]);
    await signInFromPopup();
    await until(() => screen.queryByText("Select your state") !== null, "the state popup");
    fireEvent.click(within(popup()!).getByRole("button", { name: "Cancel" }));
    await until(() => payButton() !== undefined, "the cart, ready to pay again");
    expect(paymentFrame()).toBeNull();
    expect(server.cart).toEqual([1]);
  });

  it("keeps the cart when the OTP popup is closed", async () => {
    const server = fakeServer({ displayName: "Riya Sharma", state: "Delhi" });
    await openCart([1, 2]);
    fireEvent.click(payButton()!);
    await until(() => popup() !== null, "the OTP popup");
    fireEvent.keyDown(popup()!, { key: "Escape" });
    await until(() => popup() === null && payButton() !== undefined, "the cart");
    expect(readGuestCart().map((i) => i.id)).toEqual([1, 2]);
    expect(server.called("cart/add")).toEqual([]);
  });

  it("stops and explains when the account already owns an item", async () => {
    const server = fakeServer({ displayName: "Riya Sharma", state: "Delhi", owns: [2] });
    await openCart([1, 2]);
    await signInFromPopup();
    await until(() => screen.queryByText(/"Test Series 2" was taken out\. You already own this test series\./) !== null, "the notice");
    expect(screen.getByText(/Your total is now ₹400/)).toBeTruthy();
    expect(paymentFrame()).toBeNull();

    // Seen and accepted: the same button now pays, with no second OTP.
    await until(() => payButton() !== undefined, "the pay button");
    fireEvent.click(payButton()!);
    await until(() => paymentFrame() !== null, "the payment window");
    expect(server.called("auth/mobile-login/send-otp").length).toBe(1);
  });

  it("stops when the coupon was already used by the account, or the account had its own cart", async () => {
    fakeServer({ displayName: "Riya Sharma", state: "Delhi", couponUsed: true, cart: [9] });
    await openCart([1]);
    await applyCoupon("SAVE100");
    await until(() => screen.queryAllByText(/₹300/).length > 0, "the discounted total");
    await signInFromPopup();
    await until(() => screen.queryByText(/SAVE100 was removed\. You have already used this promo code/) !== null, "the notice");
    expect(screen.getByText(/"Test Series 9" was already in your account's cart\./)).toBeTruthy();
    expect(screen.getByText(/Your total is now ₹800/)).toBeTruthy();
    expect(paymentFrame()).toBeNull();
  });

  it("does not start a payment for a teacher account", async () => {
    const server = fakeServer({ displayName: "Asha Verma", state: null, role: "teacher" });
    await openCart([1]);
    await signInFromPopup();
    await until(() => popup() === null, "the popup to close");
    await flush();
    expect(paymentFrame()).toBeNull();
    expect(server.called("cart/add")).toEqual([]);
  });

  it("takes a bundle and its coupon from the popup to payment", async () => {
    fakeServer({ displayName: "Riya Sharma", state: "Delhi" });
    await openBundleWithCoupon();
    await signInFromPopup(buyButton);
    await until(() => paymentFrame() !== null, "the payment window");
    const url = new URL(paymentFrame()!.src);
    expect(url.pathname).toContain("payment/payu/bundle-redirect");
    expect(url.searchParams.get("bundleId")).toBe("77");
    expect(url.searchParams.get("promoCodeId")).toBe("7");
  });

  it("does not charge for a bundle the account already has", async () => {
    fakeServer({ displayName: "Riya Sharma", state: "Delhi", ownsBundle: true });
    await openBundleWithCoupon();
    await signInFromPopup(buyButton);
    await until(() => screen.queryByText("You're enrolled in this bundle") !== null, "the enrolled bundle page");
    expect(paymentFrame()).toBeNull();
  });

  it("shows the full bundle price again when the account already used the coupon", async () => {
    fakeServer({ displayName: "Riya Sharma", state: "Delhi", couponUsed: true });
    await openBundleWithCoupon();
    await signInFromPopup(buyButton);
    await until(() => popup() === null && buyButton() !== undefined, "the bundle page");
    expect(paymentFrame()).toBeNull();
    expect(screen.queryAllByText(/₹400/).length).toBe(0);
    expect(screen.queryAllByText(/₹500/).length).toBeGreaterThan(0);
  });
});