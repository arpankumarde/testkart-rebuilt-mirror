import { schema, type OutputType } from "./event_GET.schema";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadStoreEvent } from "../../../helpers/teacherStoreEvents";
import { loadBlogSite, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { id } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const [site, event] = await Promise.all([loadBlogSite(teacherId), loadStoreEvent(teacherId, id)]);
    return storeJson({ site, event } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}