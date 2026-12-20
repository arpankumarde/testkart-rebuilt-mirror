import superjson from "superjson";
import { schema, type OutputType } from "./appearance_POST.schema";
import { requireStoreOwner, storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { loadStoreAppearance, refreshStoreSettings, saveStoreAppearance } from "../../../helpers/teacherStoreAppearance";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: true });
    await saveStoreAppearance(store.id, input);
    await refreshStoreSettings(store);
    return storeJson((await loadStoreAppearance(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}