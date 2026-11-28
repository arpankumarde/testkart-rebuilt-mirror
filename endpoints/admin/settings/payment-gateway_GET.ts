import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getConfiguredCheckoutGateways } from "../../../helpers/checkoutGateway";
import { getCashfreeConfig } from "../../../helpers/cashfree";
import { getConfiguredLiveGateway } from "../../../helpers/liveGateway";
import type { OutputType } from "./payment-gateway_GET.schema";

export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    let cashfreeMode: OutputType["cashfreeMode"] = "not_configured";
    try {
      cashfreeMode = getCashfreeConfig().mode;
    } catch {
      cashfreeMode = "not_configured";
    }
    const output: OutputType = {
      gateways: await getConfiguredCheckoutGateways(),
      liveGateway: await getConfiguredLiveGateway(),
      cashfreeMode,
      payuConfigured: !!process.env.PAYU_MERCHANT_KEY && !!process.env.PAYU_MERCHANT_SALT,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed to fetch settings" }), { status: 400 });
  }
}
