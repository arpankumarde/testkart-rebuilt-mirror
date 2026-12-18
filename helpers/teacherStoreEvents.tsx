import { formatEventTime } from "./storeEvents";
import { stripEventBanner } from "./eventPrice";
import { sql } from "kysely";
import { db } from "./db";
import { getObjectUrl } from "./r2Client";
import { deleteOwnedR2Files, isUploadIssuedTo } from "./r2FileOwnership";
import { eventEndsAt, eventProblem, freeEventSlug, joinUrlOf, MAX_EVENTS } from "./storeEvents";
import { STORE_FILE_FOLDER } from "./storePosts";
import { StoreRefusal } from "./teacherStore";
import type { StoreEvent } from "../endpoints/teacher/events/event_GET.schema";
import type { InputType as EventInput } from "../endpoints/teacher/events/save_POST.schema";

const DELETED = "This event was deleted.";

/** How many students registered, for queries on store_events. */
export const eventAmount=sql<number>`coalesce((select amount from teach_forms where event_id=store_events.id),0)::float8`;
export const eventFormId=sql<string|null>`(select id from teach_forms where event_id=store_events.id and amount>0)`;
export const registrationCount = sql<number>`(
  select count(*)::int from store_event_registrations r where r.event_id = store_events.id)`;

export async function loadStoreEvent(teacherId: number, id: number): Promise<StoreEvent> {
  const event = await db
    .selectFrom("storeEvents")
    .innerJoin("stores", "stores.id", "storeEvents.storeId")
    .select([
      "storeEvents.id",
      "storeEvents.title",
      "storeEvents.slug",
      "storeEvents.content",
      "storeEvents.coverUrl",
      "storeEvents.coverKey",
      "storeEvents.startsAt",
      "storeEvents.endsAt",
      "storeEvents.registrationClosesAt",
      "storeEvents.isOnline",
      "storeEvents.joinUrl",
      "storeEvents.venue",
      "storeEvents.capacity",
      "storeEvents.published",
      "storeEvents.updatedAt",
      registrationCount.as("registrations"),eventAmount.as("amount"),eventFormId.as("formId"),
    ])
    .where("storeEvents.id", "=", id)
    .where("stores.teacherId", "=", teacherId)
    .executeTakeFirst();
  if (!event) throw new StoreRefusal(DELETED, 404);
  return {...event,content:stripEventBanner(event.content)};
}

/** Creates or changes one event and returns its id. The store row is locked, so the limit and addresses hold. */
export async function saveStoreEvent(storeId: number, teacherId: number, input: EventInput): Promise<number> {
  const { id, replacedCover } = await db.transaction().execute(async (trx) => {
    await trx.selectFrom("stores").select("id").where("id", "=", storeId).forUpdate().execute();
    const others = await trx.selectFrom("storeEvents").select(["id", "slug"]).where("storeId", "=", storeId).execute();
    // Locked too, so nobody registers between the seat check below and the save.
    const existing =
      input.id === null
        ? null
        : await trx
            .selectFrom("storeEvents")
            .selectAll()
            .where("storeId", "=", storeId)
            .where("id", "=", input.id)
            .forUpdate()
            .executeTakeFirst();

    if (existing === undefined) throw new StoreRefusal(DELETED, 404);
    if (existing && existing.updatedAt.getTime() !== input.updatedAt?.getTime()) {
      throw new StoreRefusal("Someone changed this event after you opened it. Copy your text, then reload the page.", 409);
    }
    if (!existing && others.length >= MAX_EVENTS) {
      throw new StoreRefusal(`You can keep up to ${MAX_EVENTS} events. Delete one to add another.`, 409);
    }
    const problem = eventProblem(input, input.published);
    if (problem) throw new StoreRefusal(problem, 400);

    const now = new Date();
    if (input.published && !existing?.published && eventEndsAt(input) <= now) {
      throw new StoreRefusal("This event has already ended. Change its date before you publish it.", 400);
    }
    const amount=input.amount;
    if(existing){
      const checkout=await trx.selectFrom("teachForms").select(["id","amount"]).where("eventId","=",existing.id).executeTakeFirst();
      if(checkout){
        const holds=await sql<{n:number}>`select count(*)::int as n from teach_form_responses r join orders o on o.id=r.order_id
          where r.form_id=${checkout.id}::uuid and o.status='pending' and r.created_at>now()-interval '15 minutes'`.execute(trx);
        if(holds.rows[0].n && (Number(checkout.amount)!==amount||existing.capacity!==input.capacity||!input.published))
          throw new StoreRefusal("A student is checking out. Wait up to 15 minutes before changing the fee, seats or availability.",409);
      }
    }
    if (existing && input.capacity !== null) {
      const { count } = await trx
        .selectFrom("storeEventRegistrations")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("eventId", "=", existing.id)
        .executeTakeFirstOrThrow();
      if (Number(count) > input.capacity) {
        throw new StoreRefusal(`Seats already taken: ${count}. Set at least that many.`, 409);
      }
    }

    const keepCover = existing !== null && existing.coverKey === input.coverKey;
    if (input.coverKey && !keepCover) {
      const isImage = input.coverKey.startsWith(`${STORE_FILE_FOLDER}/`) && !input.coverKey.endsWith(".pdf");
      const ours = isImage && (await isUploadIssuedTo(input.coverKey, teacherId, trx));
      if (!ours) throw new StoreRefusal("Upload the thumbnail again.", 400);
    }

    const values = {
      title: input.title,
      content: stripEventBanner(input.content),
      coverKey: input.coverKey,
      coverUrl: input.coverKey ? await getObjectUrl(input.coverKey) : null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      registrationClosesAt: input.registrationClosesAt,
      isOnline: input.isOnline,
      joinUrl: input.isOnline ? joinUrlOf(input.joinUrl) : null,
      venue: input.isOnline ? null : input.venue || null,
      capacity: input.capacity,
      published: input.published,
      publishedAt: existing?.publishedAt ?? (input.published ? now : null),
      // The address is fixed the first time an event goes live, so shared links keep working.
      slug: existing?.publishedAt
        ? existing.slug
        : freeEventSlug(
            input.title,
            others.filter((event) => event.id !== input.id).map((event) => event.slug)
          ),
      updatedAt: now,
    };

    if(existing)await trx.updateTable("storeEvents").set(values).where("id","=",existing.id).execute();
    const eventId=existing?.id??(await trx.insertInto("storeEvents").values({storeId,...values}).returning("id").executeTakeFirstOrThrow()).id;
    if(amount>0){
      const fields=["Name","Email","Phone"].map((label,i)=>({label,id:label.toLowerCase(),kind:["short","email","phone"][i],options:[],required:true}));
      const description=formatEventTime(input.startsAt)+" IST · "+(input.isOnline?"Online":input.venue);
      await sql`insert into teach_forms(teacher_id,event_id,title,description,fields,amount,published)
       values(${teacherId},${eventId},${input.title},${description},${JSON.stringify(fields)}::text::jsonb,${amount},${input.published})
       on conflict(event_id) do update set title=excluded.title,description=excluded.description,amount=excluded.amount,
       published=excluded.published,version=teach_forms.version+1,updated_at=now()`.execute(trx);
    }else if(existing){
      await trx.updateTable("teachForms").set({published:false,amount:"0",version:sql`version+1`}).where("eventId","=",eventId).execute();
    }
    return {id:eventId,replacedCover:existing&& !keepCover?existing.coverKey:null};
  });
  await deleteOwnedR2Files(teacherId, [replacedCover]);
  return id;
}

export async function removeStoreEvent(storeId:number,teacherId:number,id:number){
 const removed=await db.transaction().execute(async trx=>{
  const event=await trx.selectFrom("storeEvents").select("coverKey").where("storeId","=",storeId).where("id","=",id).forUpdate().executeTakeFirstOrThrow();
  const form=await trx.selectFrom("teachForms").select("id").where("eventId","=",id).where("teacherId","=",teacherId).executeTakeFirst();
  if(form){
   if(await trx.selectFrom("teachFormResponses").select("id").where("formId","=",form.id).executeTakeFirst())
    throw new StoreRefusal("This event has payment records. Unpublish it instead.",409);
   await trx.deleteFrom("teachForms").where("id","=",form.id).execute();
  }
  await trx.deleteFrom("storeEvents").where("id","=",id).execute();
  return event;
 });
 await deleteOwnedR2Files(teacherId,[removed.coverKey]);
}