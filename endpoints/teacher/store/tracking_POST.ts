import superjson from "superjson";
import { schema, type OutputType } from "./tracking_POST.schema";
import { db } from "../../../helpers/db";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { loadStoreInfo, saveStoreTracking } from "../../../helpers/teacherStorePages";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const tracking = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: true });
    await saveStoreTracking(store.id, tracking);
    const domain = await db.selectFrom("storeDomains").select("domain").where("storeId", "=", store.id).executeTakeFirst();
    await refreshStoreAddresses({ handles: [store.handle], domains: domain ? [domain.domain] : [] });
    return storeJson((await loadStoreInfo(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
