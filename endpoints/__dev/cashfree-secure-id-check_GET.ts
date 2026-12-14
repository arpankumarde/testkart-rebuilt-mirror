import { fixedIpFetch } from "@floot/egress";
import superjson from "superjson";
import { CASHFREE_ClIENT_ID } from "../../helpers/_publicConfigs";
import type { OutputType, CheckResult } from "./cashfree-secure-id-check_GET.schema";

const urls = [
  "https://api.cashfree.com/verification/pan",
  "https://api.cashfree.com/verification/bank-account/sync",
] as const;

async function check(
  url: string,
  via: CheckResult["via"],
  clientId: string,
  secret: string
): Promise<CheckResult> {
  try {
    const send = via === "fixedIp" ? fixedIpFetch : fetch;
    const response = await send(url, {
      method: "POST",
      headers: {
        "x-client-id": clientId,
        "x-client-secret": secret,
        "Content-Type": "application/json",
      },
      body: "{}",
    });

    const body = (await response.text()).slice(0, 500);
    if (response.status !== 400) {
      console.error("[Cashfree Secure ID check] Unexpected response", {
        url,
        via,
        status: response.status,
      });
    }

    return {
      url,
      via,
      status: response.status,
      body,
      errorCode: null,
      errorMessage: null,
      errorName: null,
    };
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (typeof error.code === "string" || typeof error.code === "number")
        ? String(error.code)
        : null;

    console.error("[Cashfree Secure ID check] Request failed", {
      url,
      via,
      errorName,
      errorCode,
      errorMessage,
    });

    return {
      url,
      via,
      status: null,
      body: null,
      errorCode,
      errorMessage,
      errorName,
    };
  }
}

export async function handle(_request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") {
    return new Response(superjson.stringify({ error: "Not available in production." }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const clientId = CASHFREE_ClIENT_ID.trim();
  const secret = process.env.CASHFREE_SECRET_ID?.trim() ?? "";
  const secretPresent = secret.length > 0;
  const secretKind: OutputType["secretKind"] = secret.startsWith("cfsk_ma_prod_")
    ? "live"
    : secret.startsWith("cfsk_ma_test_")
      ? "test"
      : "unknown";

  if (!clientId || !secretPresent) {
    console.error("[Cashfree Secure ID check] Credentials are missing", {
      clientIdPresent: Boolean(clientId),
      secretPresent,
    });
    return new Response(
      superjson.stringify({
        error: "Cashfree Secure ID credentials are missing.",
        results: [],
        secretPresent,
        secretKind,
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const results = await Promise.all(
    urls.flatMap((url) => [
      check(url, "plain", clientId, secret),
      check(url, "fixedIp", clientId, secret),
    ])
  );

  return new Response(
    superjson.stringify({ results, secretPresent, secretKind } satisfies OutputType),
    { headers: { "Content-Type": "application/json" } }
  );
}