import type { OutputType } from "./store_GET.schema";
import { loadStoreOverview, requireStoreOwner, storeErrorResponse, storeJson } from "../../helpers/teacherStore";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
