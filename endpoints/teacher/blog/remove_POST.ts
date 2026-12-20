import superjson from "superjson";
import { schema, type OutputType } from "./remove_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { armStorePostTimer } from "../../../helpers/storePostTimer";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { removeStorePost, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { id } = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: false });
    const wasScheduled = await removeStorePost(store.id, teacherId, id);
    if (wasScheduled) await armStorePostTimer();
    await refreshStoreAddresses({ storeId: store.id, parts: ["posts"] });
    return storeJson({ success: true } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}