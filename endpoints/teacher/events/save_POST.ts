import superjson from "superjson";
import { schema, type OutputType } from "./save_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { loadStoreEvent, saveStoreEvent } from "../../../helpers/teacherStoreEvents";
import { loadBlogSite, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const input = schema.parse(superjson.parse(await request.text()));
    // Taking an event down stays possible after the plan ends.
    const store = await storeForChange(teacherId, { needsPlan: input.published || input.id === null });
    const id = await saveStoreEvent(store.id, teacherId, input);
    await refreshStoreAddresses({ storeId: store.id });
    const [site, event] = await Promise.all([loadBlogSite(teacherId), loadStoreEvent(teacherId, id)]);
    return storeJson({ site, event } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}