import { schema, type OutputType } from "./check-name_GET.schema";
import { requireStoreOwner, storeErrorResponse, storeJson, storeNameRefusal } from "../../../helpers/teacherStore";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const { name } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return storeJson({ name, problem: await storeNameRefusal(name, teacherId) } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
