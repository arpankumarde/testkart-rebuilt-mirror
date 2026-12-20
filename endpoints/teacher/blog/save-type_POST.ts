import superjson from "superjson";
import { schema, type OutputType } from "./save-type_POST.schema";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";
import { storeErrorResponse, storeForChange, storeJson } from "../../../helpers/teacherStore";
import { refreshStoreSettings, saveOwnPostType } from "../../../helpers/teacherStoreAppearance";
import { requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const store = await storeForChange(teacherId, { needsPlan: true });
    const type = await saveOwnPostType(store.id, input);
    await Promise.all([
      refreshStoreSettings(store),
      type.slug !== input.slug && refreshStoreAddresses({ storeId: store.id, parts: ["posts", "redirects"] }),
    ]);
    return storeJson({ type } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}