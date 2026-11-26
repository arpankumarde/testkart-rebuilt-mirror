import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { getCashfreeReconSummary } from "../../../helpers/cashfreeRecon";
import type { OutputType } from "./cashfree-payouts_GET.schema";

/** Cashfree's last 30 days for Finance overview: collected, fees, refunds, paid to bank and waiting for payout. */
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const output: OutputType = await getCashfreeReconSummary(30);
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[CashfreePayouts] Failed:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 400 });
  }
}
