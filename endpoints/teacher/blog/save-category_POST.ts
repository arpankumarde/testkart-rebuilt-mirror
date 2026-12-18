import superjson from "superjson";
import { schema, type OutputType } from "./save-category_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { saveStoreCategory } from "../../../helpers/teacherStoreCategories";
import { requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: true });
    const category = await saveStoreCategory(store.id, input);
    // A new category has no posts, so the website does not show it yet.
    if (input.id !== null) await refreshStoreAddresses({ storeId: store.id });
    return storeJson({ category } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}