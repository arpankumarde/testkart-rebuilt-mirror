import type { CashfreeMode } from "./cashfreeCheckout";

/*
 * The HTML that loads Cashfree's SDK and opens checkout. Served from /_api responses, which carry
 * no Content Security Policy, because the SDK opens checkout by posting a form to cashfree.com and
 * app pages may only post to our own origin.
 * kind "order" inside a frame (helpers/cashfreeCheckout popup): Cashfree's modal, reported back to
 * the parent page with postMessage, with returnUrl when the server knows where the order settles.
 * kind "order" as a whole page (app WebViews), and kind "subscription": the tab goes to Cashfree
 * and comes back to the order's return URL.
 */

export type CashfreePageInput = { kind: "order" | "subscription"; sessionId: string; mode: CashfreeMode; returnUrl?: string };

const STYLE = `
  html, body { margin: 0; height: 100%; }
  body { font-family: "Plus Jakarta Sans", Arial, sans-serif; display: flex; align-items: center; justify-content: center; color: #2b1d14; }
  body.full { background: #fbf7f2; }
  body.popup { background: transparent; }
  .box { max-width: 420px; margin: 16px; padding: 28px 24px; text-align: center; background: #ffffff; border: 1px solid #e6dccf; border-radius: 12px; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  p { font-size: 15px; line-height: 1.5; margin: 0; color: #4a3a2e; }
  .loader { width: 36px; height: 36px; margin: 20px auto 0; border: 4px solid #eadfd2; border-top-color: #903209; border-radius: 50%; animation: spin 1s linear infinite; }
  a { display: inline-block; margin-top: 18px; padding: 10px 18px; border-radius: 20px 20px 20px 8px; background: #fdba91; color: #2b1d14; border: 1px solid #d9692f; box-shadow: 0 3px 0 #d9692f; text-decoration: none; font-weight: 700; transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease; }
  a:hover { background: #fca777; box-shadow: 0 5px 0 #d9692f; transform: translateY(-2px); }
  a:active { box-shadow: 0 1px 0 #d9692f; transform: translateY(2px); }
  @keyframes spin { to { transform: rotate(360deg); } }
`;

const page = (bodyClass: string, body: string, script = ""): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Opening payment</title>
<style>${STYLE}</style>
</head>
<body class="${bodyClass}">
<div class="box" id="box">${body}</div>
${script}
</body>
</html>`;

export const htmlResponse = (content: string, status = 200): Response =>
  new Response(content, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

/** Static messages only. Inside the popup frame it closes the popup and hands the message to the page. */
export const cashfreeFailurePage = (message: string, backHref = "javascript:history.back()"): string =>
  page(
    "full",
    `<h1>Payment could not start</h1><p>${message}</p><a href="${backHref}">Go back</a>`,
    `<script>if (window.parent !== window) window.parent.postMessage({ type: "testkart-cashfree", status: "error", message: ${JSON.stringify(
      message
    )} }, window.location.origin);</script>`
  );

export function cashfreeCheckoutPage(input: CashfreePageInput): string {
  const config = JSON.stringify(input).replace(/</g, "\\u003c");
  const script = `<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
<script>
(function () {
  var cfg = ${config};
  var inPopup = cfg.kind === "order" && window.parent !== window;
  if (inPopup && document.body.className !== "popup") {
    document.body.className = "popup";
    document.getElementById("box").innerHTML = '<div class="loader"></div>';
  }
  function report(status, message) {
    window.parent.postMessage({ type: "testkart-cashfree", status: status, message: message || "", returnUrl: cfg.returnUrl || "" }, window.location.origin);
  }
  function fail(message) {
    message = message || "Please go back and try again.";
    if (inPopup) return report("error", message);
    document.getElementById("box").innerHTML = '<h1>Payment could not start</h1><p></p><a href="javascript:history.back()">Go back</a>';
    document.querySelector("#box p").textContent = message;
  }
  if (!window.Cashfree) return fail("The payment window could not be loaded. Check your connection and try again.");
  var cashfree = window.Cashfree({ mode: cfg.mode });
  var started = cfg.kind === "subscription"
    ? cashfree.subscriptionsCheckout({ subsSessionId: cfg.sessionId, redirectTarget: "_self" })
    : cashfree.checkout({ paymentSessionId: cfg.sessionId, redirectTarget: inPopup ? "_modal" : "_self" });
  Promise.resolve(started).then(function (result) {
    if (result && result.error) return fail(result.error.message);
    if (inPopup && result && result.paymentDetails) report("done");
  }, function (err) {
    fail(err && err.message);
  });
})();
</script>`;
  return input.kind === "order"
    ? page("popup", `<div class="loader"></div>`, script)
    : page("full", `<h1>Opening secure payment</h1><p>Please wait and do not close this page.</p><div class="loader"></div>`, script);
}

/**
 * The checkout for server-rendered checkouts (cart, bundle, pay link): a whole page in app
 * WebViews, the popup when a web page loads it in its frame (helpers/cashfreeCheckout).
 */
export const cashfreeFullPageCheckout = (input: Omit<CashfreePageInput, "kind">): string =>
  cashfreeCheckoutPage({ kind: "order", ...input }).replace('<body class="popup">', '<body class="full">').replace(
    '<div class="box" id="box"><div class="loader"></div></div>',
    '<div class="box" id="box"><h1>Opening secure payment</h1><p>Please wait and do not close this page.</p><div class="loader"></div></div>'
  );
