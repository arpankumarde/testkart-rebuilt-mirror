import superjson from "superjson";
import { schema, type OutputType } from "./message_POST.schema";
import { db } from "../../helpers/db";
import { saveStoreMessage } from "../../helpers/storeMessages";
import { sendStoreMessageEmail } from "../../helpers/storeMessageEmail";
import { getSubmissionClientInfo } from "../../helpers/submissionClientInfo";
import { verifyTeachAppCall } from "../../helpers/teachAppSignature";
import { hasStorePlan, storeErrorResponse, storeJson, StoreRefusal } from "../../helpers/teacherStore";
import { savedStoreContact } from "../../helpers/teacherStorePages";

const NOT_SENT = "Your message could not be sent. Please try again in a few minutes.";

/**
 * Called by TeachApp, signed, when a visitor sends the form on a website's Contact page. Emails the
 * teacher, with the visitor as the reply address. The store and the visitor's IP come from the
 * signed headers, not the body.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const call = await verifyTeachAppCall(request);
    if (!call?.storeId) return storeJson({ error: "Forbidden" }, 403);
    const input = schema.parse(superjson.parse(await request.text()));

    const store = await db
      .selectFrom("stores")
      .innerJoin("teachers", "teachers.id", "stores.teacherId")
      .select([
        "stores.id",
        "stores.teacherId",
        "stores.settings",
        "teachers.displayName",
        "teachers.academyName",
        "teachers.publicEmail",
        "teachers.email",
      ])
      .where("stores.id", "=", call.storeId)
      .where("stores.status", "=", "active")
      .executeTakeFirst();
    if (!store || !(await hasStorePlan(store.teacherId))) throw new StoreRefusal(NOT_SENT, 404);

    const { contact, saved } = savedStoreContact(store.settings);
    const to = contact.supportEmail || (saved ? null : store.publicEmail) || store.email;
    if (!to) throw new StoreRefusal(NOT_SENT, 502);

    const messageId = await saveStoreMessage(store.id, call.clientIp, input, getSubmissionClientInfo(request));
    const result = await sendStoreMessageEmail({
      to,
      teacherName: store.displayName,
      storeName: store.academyName || store.displayName,
      idempotencyKey: `store-message-${messageId}`,
      ...input,
    });
    if (!result.success) {
      console.error(`Store message ${messageId} was saved but not emailed:`, result.error);
      throw new StoreRefusal(NOT_SENT, 502);
    }
    await db.updateTable("storeMessages").set({ emailedAt: new Date() }).where("id", "=", messageId).execute();
    return storeJson({ sent: true } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}
