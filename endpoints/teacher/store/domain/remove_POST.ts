import type { OutputType } from "./remove_POST.schema";
import { db } from "../../../../helpers/db";
import { loadStoreOverview, requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../../helpers/teacherStore";
import { refreshStoreAddresses } from "../../../../helpers/teachAppRequest";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const store = await storeForChange(teacherId, { needsPlan: false });
    const removed = await db.deleteFrom("storeDomains").where("storeId", "=", store.id).returning("domain").executeTakeFirst();
    if (removed) await refreshStoreAddresses({ handles: [store.handle], domains: [removed.domain] });
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
