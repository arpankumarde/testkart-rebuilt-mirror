import {getObjectUrl} from "../../../helpers/r2Client";
import {deleteOwnedR2Files,isUploadIssuedTo} from "../../../helpers/r2FileOwnership";
import {STORE_FILE_FOLDER} from "../../../helpers/storePosts";
import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {requireStoreOwner,StoreRefusal} from "../../../helpers/teacherStore";
import {formFee,failure,live,readBody,reply} from "../../../helpers/teachFormServer";
import {schema} from "./forms_POST.schema";
export async function handle(request:Request){
 try{
 const teacher=await requireStoreOwner(request);
 const input=schema.parse(await readBody(request));
 if(input.action==="list"){
 const {rows}=await sql`select f.id,f.version,f.title,f.description,f.cover_key as "coverKey",f.cover_url as "coverUrl",f.fields,f.amount::float8 as amount,f.published,f.promote,
 count(r.id) filter(where r.amount=0 or o.status='completed')::int responses,
 count(r.id) filter(where o.status='pending')::int pending
 from teach_forms f left join teach_form_responses r on r.form_id=f.id left join orders o on r.order_id=o.id
 where f.event_id is null and f.teacher_id=${teacher} group by f.id order by f.updated_at desc`.execute(db);
 return reply({forms:rows,rate:await formFee(teacher)});
 }
 if(input.action==="responses"){
 const {rows}=await sql`select r.id,r.created_at as created,r.fields,r.answers,r.amount::float8 as amount,r.order_id as "order",
 case when r.amount=0 then 'Free' when o.status='completed' then 'Paid' else coalesce(initcap(o.status::text),'Pending') end status
 from teach_form_responses r join teach_forms f on f.id=r.form_id left join orders o on o.id=r.order_id
 where f.teacher_id=${teacher} and f.id=${input.id}::uuid order by r.created_at desc,r.id limit 21 offset ${(input.page-1)*20}`.execute(db);
 return reply({rows:rows.slice(0,20),more:rows.length>20});
 }
 await live(teacher);
 if(input.action==="promote"){
 await db.transaction().execute(async trx=>{
 if(!input.promote){
  await trx.updateTable("teachForms").set({promote:false}).where("id","=",input.id).where("teacherId","=",teacher).execute();
  return;
 }
 await trx.updateTable("teachForms").set({promote:false}).where("teacherId","=",teacher).where("promote","=",true).execute();
 const chosen=await trx.updateTable("teachForms").set({promote:true}).where("id","=",input.id).where("teacherId","=",teacher).where("eventId","is",null).where("published","=",true).returning("id").executeTakeFirst();
 if(!chosen)throw new StoreRefusal("Publish this form before you promote it.",409);
 });
 return reply({id:input.id});
 }
 const {title,description,amount,fields,published,id,version}=input;
 const prev=id?await db.selectFrom("teachForms").select(["coverKey","coverUrl"]).where("id","=",id).where("teacherId","=",teacher).where("eventId","is",null).where("version","=",version).executeTakeFirst():null;
 if(id&&!prev)throw new StoreRefusal("This form changed. Reload before editing.",409);
 const coverKey=input.coverKey===undefined?prev?.coverKey??null:input.coverKey;
 let coverUrl=prev?.coverUrl??null;
 if(!coverKey)coverUrl=null;
 else if(coverKey!==prev?.coverKey){
   if(!coverKey.startsWith(STORE_FILE_FOLDER+"/")||!/[.](?:png|jpe?g|webp|gif)$/i.test(coverKey)||!await isUploadIssuedTo(coverKey,teacher))
     throw new StoreRefusal("Please upload your thumbnail again.",400);
   coverUrl=await getObjectUrl(coverKey);
 }
 const data=JSON.stringify(fields);
 const result=id?await sql<{id:string}>`update teach_forms set title=${title},description=${description},fields=${data}::text::jsonb,
cover_key=${coverKey},cover_url=${coverUrl},amount=${amount},published=${published},promote=promote and ${published},version=version+1,updated_at=now()
 where event_id is null and teacher_id=${teacher} and id=${id}::uuid and version=${version} returning id`.execute(db):
 await sql<{id:string}>`insert into teach_forms(teacher_id,title,description,fields,amount,published,cover_key,cover_url)
 values(${teacher},${title},${description},${data}::text::jsonb,${amount},${published},${coverKey},${coverUrl}) returning id`.execute(db);
 if(!result.rows.length)throw new StoreRefusal("This form changed. Reload before editing.",409);
 if(prev?.coverKey&&prev.coverKey!==coverKey)await deleteOwnedR2Files(teacher,[prev.coverKey]);
 return reply(result.rows[0]);
 }catch(e){return failure(e)}
}