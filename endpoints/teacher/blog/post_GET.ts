import { schema, type OutputType } from "./post_GET.schema";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadBlogSite, loadStorePost, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { id } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const [site, post] = await Promise.all([loadBlogSite(teacherId), loadStorePost(teacherId, id)]);
    return storeJson({ site, post } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}