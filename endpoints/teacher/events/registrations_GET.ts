import {sql} from "kysely";
import { schema, type OutputType } from "./registrations_GET.schema";
import { db } from "../../../helpers/db";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadStoreEvent } from "../../../helpers/teacherStoreEvents";
import { requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const { id } = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    // Refuses an event of another teacher before any student details are read.
    const event = await loadStoreEvent(teacherId, id);
    const registrations = await db
      .selectFrom("storeEventRegistrations")
      .select(["id", "name", "email", "phone", "createdAt","orderId",sql<number>`coalesce((select total_amount from orders where id=store_event_registrations.order_id),0)::float8`.as("amount")])
      .where("eventId", "=", event.id)
      .orderBy("createdAt", "desc")
      .orderBy("id", "desc")
      .execute();
    const {rows:review}=await sql<{orderId:number;name:string;amount:string}>`
     select o.id as order_id,r.answers->>'name' as name,r.amount
     from teach_forms f join teach_form_responses r on r.form_id=f.id join orders o on r.order_id=o.id
     where f.teacher_id=${teacherId} and f.event_id=${id} and o.status='completed' and o.refunded_at is null
       and not exists(select 1 from store_event_registrations er where er.order_id=o.id)`.execute(db);
    return storeJson({ event, registrations, review } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}