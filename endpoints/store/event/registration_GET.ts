// floot:external
import { schema, type OutputType } from "./registration_GET.schema";
import { requireStoreStudent } from "../../../helpers/storeCheckoutServer";
import { loadStudentRegistration } from "../../../helpers/storeEventRegistration";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";

/** Called by TeachApp, signed, to show a student whether they are registered for an event. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, store } = await requireStoreStudent(request);
    const { eventId } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const result = await loadStudentRegistration({ storeId: store.id, studentId: user.id, eventId });
    return storeJson(result satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}