import type { OutputType } from "./check_POST.schema";
import { db } from "../../../../helpers/db";
import {
  StoreRefusal,
  loadStoreOverview,
  requireStoreOwner,
  storeErrorResponse,
  storeForChange,
  storeJson,
} from "../../../../helpers/teacherStore";
import { runStoreDomainCheck } from "../../../../helpers/teachAppRequest";

/* Repeated presses reuse the last answer: each check can ask for a certificate, and those are rationed. */
const MIN_GAP_MS = 15_000;

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const store = await storeForChange(teacherId, { needsPlan: true });
    const row = await db
      .selectFrom("storeDomains")
      .select("checkedAt")
      .where("storeId", "=", store.id)
      .executeTakeFirst();
    if (!row) throw new StoreRefusal("Add your domain first.", 404);

    const recent = row.checkedAt && Date.now() - new Date(row.checkedAt).getTime() < MIN_GAP_MS;
    if (!recent && !(await runStoreDomainCheck(store.id))) {
      throw new StoreRefusal("The check is taking longer than usual. Wait a minute, then check again.", 504);
    }
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
