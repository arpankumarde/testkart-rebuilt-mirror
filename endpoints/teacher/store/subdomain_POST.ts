import superjson from "superjson";
import { schema, type OutputType } from "./subdomain_POST.schema";
import { db } from "../../../helpers/db";
import { loadStoreOverview, requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const { enabled } = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: false });
    await db
      .updateTable("stores")
      .set({ subdomainEnabled: enabled, updatedAt: new Date() })
      .where("id", "=", store.id)
      .execute();
    await refreshStoreAddresses({ handles: [store.handle] });
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
