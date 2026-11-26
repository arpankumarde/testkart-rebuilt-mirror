import superjson from "superjson";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { syncCashfreeRecon } from "../../../helpers/cashfreeRecon";
import { schema, type OutputType } from "./cashfree-recon-sync_POST.schema";

export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const text = await request.text();
    const { days } = schema.parse(text ? superjson.parse(text) : {});
    const result: OutputType = await syncCashfreeRecon({ trigger: "admin", days });
    return new Response(superjson.stringify(result), { status: result.error ? 502 : 200 });
  } catch (error) {
    console.error("[CashfreeReconSync] Failed:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 400 });
  }
}
