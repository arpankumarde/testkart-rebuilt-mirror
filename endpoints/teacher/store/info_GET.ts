import type { OutputType } from "./info_GET.schema";
import { requireStoreOwner, storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadStoreInfo } from "../../../helpers/teacherStorePages";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    return storeJson((await loadStoreInfo(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
