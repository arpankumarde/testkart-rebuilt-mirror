import { db } from "./db";
import { sql } from "kysely";
import { salesDevice } from "./salesDevice";

// Lock the original submission so a retry or manual sync cannot duplicate its note.
export async function linkEnquiry(kind:"contact"|"teacher", id:number, request?:Request) {
  return db.transaction().execute(async trx=>{
    const table = kind==="contact" ? "contactSubmissions" : "teacherInquiries";
    const item = kind==="contact"
      ? await trx.selectFrom("contactSubmissions").selectAll().where("id","=",id).forUpdate().executeTakeFirstOrThrow()
      : await trx.selectFrom("teacherInquiries").selectAll().where("id","=",id).forUpdate().executeTakeFirstOrThrow();
    if(item.salesContactId) return 0;
    const type = kind==="teacher" ? "Teacher enquiry" : "source" in item && item.source==="white-label" ? "White-label" : "Contact";
    const email = item.email.trim().toLowerCase();
    const raw = (item.phone||"").replace(/\D/g,"").replace(/^(?:91|0)(?=[6-9]\d{9}$)/,"");
    const phone = /^[6-9]\d{9}$/.test(raw) ? raw : null;
    for(const key of [email,phone].filter(Boolean).sort()) {
      await sql`select pg_advisory_xact_lock(hashtext(${key}))`.execute(trx);
    }
    const owners = await trx.selectFrom("teachers").select("id")
      .where(eb=>eb.or([eb("email","=",email),...(phone?[eb("mobileNumber","=",phone)]:[])]))
      .limit(2).execute();
    const owner = owners.length===1 ? owners[0].id : null;
    let row = owner ? await trx.selectFrom("salesContacts").select("id").where("userId","=",owner).executeTakeFirst() : undefined;
    if(!row && owners.length===0) {
      row = await trx.selectFrom("salesContacts").select("id").where("userId","is",null)
        .where(eb=>eb.or([eb("leadEmail","=",email),...(phone?[eb("leadPhone","=",phone)]:[])]))
        .$if(!!phone, q=>q.where(eb=>eb.or([eb("leadPhone","is",null),eb("leadPhone","=",phone!)])))
        .orderBy("id","desc").forUpdate().executeTakeFirst();
    }
    const at = item.createdAt ?? new Date();
    const device = request ? salesDevice(request,type) : null;
    if(!row) {
      row = await trx.insertInto("salesContacts").values({
        source:"contact", userId:owner, leadName:item.name, leadPhone:phone, leadEmail:email,
        stage:"new", createdAt:at, updatedAt:new Date(),deviceSummary:device
      }).returning("id").executeTakeFirstOrThrow();
    }
    await trx.updateTable("salesContacts").set({
      enquirySources:sql<string[]>`array_append(array_remove(coalesce(enquiry_sources,'{}'),${type}::text),${type}::text)`,
      lastEnquiryAt:sql<Date>`greatest(last_enquiry_at,${at}::timestamptz)`,
      deviceSummary:sql<string|null>`coalesce(device_summary,${device}::text)`,
      leadPhone:sql<string|null>`coalesce(lead_phone,${phone}::text)`,
      updatedAt:new Date()
    }).where("id","=",row.id).execute();
    const topic = "subject" in item ? item.subject : "instituteName" in item ? item.instituteName : "";
    const note = [type+" #"+id, item.name,email,item.phone,topic,item.message].filter(Boolean).join("\n").slice(0,6000);
    await trx.insertInto("salesContactNotes").values({salesContactId:row.id,note,createdBy:"Website",createdAt:at,disposition:null}).execute();
    await trx.updateTable(table).set({salesContactId:row.id}).where("id","=",id).execute();
    return 1;
  });
}

export async function syncEnquiries(){
  const contacts = await db.selectFrom("contactSubmissions").select("id").where("salesContactId","is",null)
    .where("status","!=","archived").where(eb=>eb.or([eb("source","=","white-label"),eb("salesRequested","=",true)])).limit(100).execute();
  const teachers = await db.selectFrom("teacherInquiries").select("id").where("salesContactId","is",null).where("status","=","pending").limit(100).execute();
  let count=0;
  for(const c of contacts) count+=await linkEnquiry("contact",c.id);
  for(const t of teachers) count+=await linkEnquiry("teacher",t.id);
  return count;
}