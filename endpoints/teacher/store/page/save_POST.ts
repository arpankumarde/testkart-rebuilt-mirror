import superjson from "superjson";
import { schema, type OutputType } from "./save_POST.schema";
import { refreshStoreAddresses } from "../../../../helpers/teachAppRequest";
import { requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../../helpers/teacherStore";
import { loadStoreInfo, saveStorePage } from "../../../../helpers/teacherStorePages";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const input = schema.parse(superjson.parse(await request.text()));
    // Taking a page down stays possible after the plan ends.
    const store = await storeForChange(teacherId, { needsPlan: input.published });
    const kind = await saveStorePage(store.id, input);
    await refreshStoreAddresses({ storeId: store.id });
    return storeJson({ kind, info: await loadStoreInfo(teacherId) } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
