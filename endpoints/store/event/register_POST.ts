// floot:external
import superjson from "superjson";
import { schema, type OutputType } from "./register_POST.schema";
import { requireStoreStudent } from "../../../helpers/storeCheckoutServer";
import { registerForStoreEvent } from "../../../helpers/storeEventRegistration";
import { getSubmissionClientInfo } from "../../../helpers/submissionClientInfo";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";

/** Called by TeachApp, signed, when a signed-in student registers for an event on a teacher's website. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, store } = await requireStoreStudent(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const result = await registerForStoreEvent({ storeId: store.id, studentId: user.id }, input, getSubmissionClientInfo(request));
    return storeJson(result satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}