import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { cashfreeGatewayEnv } from "../../../helpers/cashfree";
import { getCashfreeReconIssues } from "../../../helpers/cashfreeRecon";
import type { OutputType } from "./cashfree-recon_GET.schema";

/** The Cashfree check strip on Transactions: when Cashfree was last compared and what does not match. */
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const env = cashfreeGatewayEnv();
    const [issues, lastRun] = await Promise.all([
      getCashfreeReconIssues(),
      db
        .selectFrom("cashfreeReconRuns")
        .select(["startedAt", "finishedAt", "error"])
        .where("gatewayEnv", "=", env)
        .orderBy("startedAt", "desc")
        .limit(1)
        .executeTakeFirst(),
    ]);
    const output: OutputType = { env, lastRun: lastRun ?? null, issues };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("[CashfreeRecon] Failed:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: message }), { status: 400 });
  }
}
