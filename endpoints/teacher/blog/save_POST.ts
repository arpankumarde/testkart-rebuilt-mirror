import superjson from "superjson";
import { schema, type OutputType } from "./save_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { loadBlogSite, loadStorePost, requireStoreWriter, saveStorePost } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const input = schema.parse(superjson.parse(await request.text()));
    // Taking a post down stays possible after the plan ends.
    const store = await storeForChange(teacherId, { needsPlan: input.published || input.id === null });
    const id = await saveStorePost(store.id, teacherId, input);
    await refreshStoreAddresses({ storeId: store.id });
    const [site, post] = await Promise.all([loadBlogSite(teacherId), loadStorePost(teacherId, id)]);
    return storeJson({ site, post } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}