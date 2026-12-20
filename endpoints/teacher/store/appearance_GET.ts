import type { OutputType } from "./appearance_GET.schema";
import { requireStoreOwner, storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadStoreAppearance } from "../../../helpers/teacherStoreAppearance";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    return storeJson((await loadStoreAppearance(teacherId)) satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}