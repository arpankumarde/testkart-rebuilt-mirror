import type { OutputType } from "./domain-down_POST.schema";
import { db } from "../../helpers/db";
import { sendStoreDomainDownEmail } from "../../helpers/storeDomainEmail";
import { verifyTeachAppCall } from "../../helpers/teachAppSignature";
import { hasStorePlan, storeErrorResponse, storeJson } from "../../helpers/teacherStore";

/**
 * Called by TeachApp's domain check, signed, when a store's connected domain has stopped working and
 * its teachapp.in address opens the store again. TeachApp calls on every check until downNotifiedAt
 * is set, so a failed send is tried again. The store comes from the signed header, not the body.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const call = await verifyTeachAppCall(request);
    if (!call?.storeId) return storeJson({ error: "Forbidden" }, 403);

    const row = await db
      .selectFrom("storeDomains")
      .innerJoin("stores", "stores.id", "storeDomains.storeId")
      .innerJoin("teachers", "teachers.id", "stores.teacherId")
      .select([
        "storeDomains.id",
        "storeDomains.domain",
        "storeDomains.problem",
        "storeDomains.downAt",
        "stores.handle",
        "stores.subdomainEnabled",
        "stores.teacherId",
        "teachers.email",
        "teachers.emailBouncedAt",
        "teachers.displayName",
      ])
      .where("storeDomains.storeId", "=", call.storeId)
      .where("storeDomains.status", "=", "connected")
      .where("storeDomains.downAt", "is not", null)
      .where("storeDomains.downNotifiedAt", "is", null)
      .where("stores.status", "=", "active")
      .executeTakeFirst();
    if (!row?.downAt || !row.email || row.emailBouncedAt || !(await hasStorePlan(row.teacherId))) {
      return storeJson({ sent: false } satisfies OutputType);
    }

    const result = await sendStoreDomainDownEmail({
      to: row.email,
      teacherName: row.displayName,
      domain: row.domain,
      handle: row.handle,
      subdomainEnabled: row.subdomainEnabled,
      problem: row.problem,
      idempotencyKey: `store-domain-down-${row.id}-${new Date(row.downAt).getTime()}`,
    });
    if (!result.success) return storeJson({ error: "The email was not sent." }, 502);

    await db
      .updateTable("storeDomains")
      .set({ downNotifiedAt: new Date() })
      .where("id", "=", row.id)
      .where("downAt", "is not", null)
      .execute();
    return storeJson({ sent: true } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}