import superjson from "superjson";
import { schema, type OutputType } from "./remove-type_POST.schema";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { refreshStoreSettings, removeOwnPostType } from "../../../helpers/teacherStoreAppearance";
import { requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { slug } = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: false });
    await removeOwnPostType(store.id, slug);
    await refreshStoreSettings(store);
    return storeJson({ success: true } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}