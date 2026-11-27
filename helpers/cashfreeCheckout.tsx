export type CashfreeMode = "sandbox" | "production";

/** What the purchase endpoints hand the browser so it can open Cashfree's payment window. */
export type CashfreeCheckoutSession = {
  orderId: number;
  cashfreeOrderId: string;
  paymentSessionId: string;
  mode: CashfreeMode;
};

/*
 * Cashfree's SDK opens checkout by posting a form to cashfree.com, which the site's Content
 * Security Policy (form-action) blocks on app pages, popup and redirect alike. So the SDK runs
 * on pages served from /_api, which carry no such policy: inside a full-screen transparent frame
 * for the one-time popup, or as the whole tab for autopay.
 */
const REDIRECT_PATH = "/_api/payment/cashfree/redirect";
const CASHFREE_RETURN_PATH = "/_api/payment/cashfree/return";

const submitToRedirect = (
  target: string,
  fields: { kind: "order" | "subscription"; sessionId: string; mode: CashfreeMode }
): void => {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = REDIRECT_PATH;
  form.target = target;
  form.style.display = "none";
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
};

let popupOpen = false;

/**
 * Covers the page with a transparent frame, starts checkout inside it and settles when Cashfree
 * is done. Pages under /_api stay in the frame: Cashfree's popup, and the PayU, free-order and
 * error pages of the server checkouts (PayU's form leaves through the top window). As soon as the
 * frame reaches a site page (a redirect-style finish, a free order, "Go back"), the whole tab
 * follows it. "done" from the popup moves the tab to the order's return URL; a closed or failed
 * popup removes the frame and rejects with the message.
 */
const openCheckoutFrame = (start: (frameName: string, frame: HTMLIFrameElement) => void, doneUrl?: string): Promise<void> => {
  if (typeof window === "undefined") return Promise.reject(new Error("Payments can only start in the browser."));
  if (popupOpen) return Promise.resolve();
  popupOpen = true;
  return new Promise<void>((resolve, reject) => {
    const frameName = `cashfree-popup-${Date.now()}`;
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:transparent;";
    const loading = document.createElement("div");
    loading.setAttribute("role", "status");
    loading.textContent = "Opening secure payment...";
    loading.style.cssText =
      "position:absolute;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 18px;border-radius:999px;background:#ffffff;color:#2b1d14;border:1px solid #e6dccf;font:600 14px 'Plus Jakarta Sans',Arial,sans-serif;box-shadow:0 4px 16px rgba(43,29,20,0.18);";
    overlay.appendChild(loading);
    const frame = document.createElement("iframe");
    frame.name = frameName;
    frame.title = "Secure payment";
    frame.allow = "payment; clipboard-write";
    frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;color-scheme:normal;";
    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      overlay.remove();
      document.documentElement.style.overflow = previousOverflow;
      popupOpen = false;
    };

    const goToResult = (href: string) => {
      window.removeEventListener("message", onMessage);
      window.location.assign(href);
      resolve();
    };

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; status?: string; message?: string; returnUrl?: string } | null;
      if (!data || data.type !== "testkart-cashfree") return;
      if (data.status === "done") {
        const returnUrl = data.returnUrl && data.returnUrl.startsWith("/") ? data.returnUrl : doneUrl;
        return goToResult(returnUrl ?? window.location.href);
      }
      cleanup();
      reject(new Error(data.message || "The payment was not completed."));
    }
    window.addEventListener("message", onMessage);

    frame.addEventListener("load", () => {
      let href: string | null = null;
      try {
        href = frame.contentWindow?.location.href ?? null;
      } catch {
        href = null;
      }
      if (!href || href === "about:blank") return;
      loading.remove();
      const url = new URL(href);
      if (url.origin === window.location.origin && !url.pathname.startsWith("/_api/")) goToResult(url.href);
    });

    start(frameName, frame);
  });
};

/**
 * Opens Cashfree's popup for a live class order. Live class orders return to the page they
 * started on, so once Cashfree finishes this reloads the page with ?order_id=...&gateway=cashfree
 * and the page's own verify step takes over.
 */
export const startCashfreeCheckout = (session: CashfreeCheckoutSession): Promise<void> =>
  openCheckoutFrame(
    (frameName) => submitToRedirect(frameName, { kind: "order", sessionId: session.paymentSessionId, mode: session.mode }),
    `${typeof window === "undefined" ? "" : window.location.pathname}?order_id=${session.orderId}&gateway=cashfree`
  );

/**
 * Opens Cashfree's popup for a live test or retried order the server already created. When it
 * is done, /_api/payment/cashfree/return settles the order and lands where PayU's would.
 */
export const startCashfreeOrderPopup = (session: CashfreeCheckoutSession): Promise<void> =>
  openCheckoutFrame(
    (frameName) => submitToRedirect(frameName, { kind: "order", sessionId: session.paymentSessionId, mode: session.mode }),
    `${CASHFREE_RETURN_PATH}?order_id=${session.orderId}`
  );

/**
 * Starts a server-rendered checkout (cart, bundle, pay link) inside the frame. With Cashfree the
 * popup opens over the current page; with PayU, a free order or an error, the server page leads
 * the whole tab on as before.
 */
export const startServerCheckout = (checkoutUrl: string): Promise<void> =>
  openCheckoutFrame((_, frame) => {
    frame.src = checkoutUrl;
  });

/** Opens Cashfree's autopay (mandate) page in this tab; it returns to the subscription's return URL. */
export const startCashfreeSubscriptionCheckout = async (session: { subsSessionId: string; mode: CashfreeMode }): Promise<void> => {
  if (typeof window === "undefined") throw new Error("Payments can only start in the browser.");
  submitToRedirect("_self", { kind: "subscription", sessionId: session.subsSessionId, mode: session.mode });
};
