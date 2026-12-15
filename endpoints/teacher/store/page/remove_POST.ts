import superjson from "superjson";
import { schema, type OutputType } from "./remove_POST.schema";
import { db } from "../../../../helpers/db";
import { refreshStoreAddresses } from "../../../../helpers/teachAppRequest";
import { requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../../helpers/teacherStore";
import { loadStoreInfo } from "../../../../helpers/teacherStorePages";

/** Deletes a page. A fixed page goes back to its template. */
export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const { kind } = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: false });
    await db.deleteFrom("storePolicies").where("storeId", "=", store.id).where("kind", "=", kind).execute();
    await refreshStoreAddresses({ storeId: store.id });
    return storeJson((await loadStoreInfo(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
