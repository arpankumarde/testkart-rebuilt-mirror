import { schema } from "./return_POST.schema";

/**
 * Where app builds up to 5.8.0 land after a zero-total cart order (helpers/freeCartOrder). The
 * order is already complete, so this changes nothing and needs no session: it sends the checkout
 * WebView to the app's payment success link. The link is fixed, never taken from the request.
 */
export async function handle(request: Request) {
  const deepLinkUrl = new URL("testkart://payment/callback");
  deepLinkUrl.searchParams.set("status", "success");

  const input = schema.safeParse({ orderId: new URL(request.url).searchParams.get("orderId") });
  if (input.success) {
    deepLinkUrl.searchParams.set("order_id", String(input.data.orderId));
  }

  return new Response("Redirecting...", {
    status: 302,
    headers: { Location: deepLinkUrl.toString() },
  });
}