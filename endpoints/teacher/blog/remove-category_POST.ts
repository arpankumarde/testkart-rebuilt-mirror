import superjson from "superjson";
import { schema, type OutputType } from "./remove-category_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { removeStoreCategory } from "../../../helpers/teacherStoreCategories";
import { requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { id } = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: false });
    await removeStoreCategory(store.id, id);
    await refreshStoreAddresses({ storeId: store.id });
    return storeJson({ success: true } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}