import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {requireStoreOwner,StoreRefusal} from "../../../helpers/teacherStore";
import {failure,readBody} from "../../../helpers/teachFormServer";
import {responseCsv} from "../../../helpers/teachFormCsv";
import type {Submission} from "../../../helpers/teachForms";
import {schema} from "./forms-export_POST.schema";
export async function handle(request:Request){
 try{
  const teacher=await requireStoreOwner(request);
  const {id}=schema.parse(await readBody(request));
  const form=await db.selectFrom("teachForms").select("id").where("teacherId","=",teacher).where("id","=",id).executeTakeFirst();
  if(!form)throw new StoreRefusal("Form not found.",404);
  const {rows}=await sql<Submission>`
   select r.id,r.created_at as created,r.fields,r.answers,r.amount::float8 as amount,r.order_id as "order",
   case when r.amount=0 then 'Free' when o.status='completed' then 'Paid' else coalesce(initcap(o.status::text),'Pending') end status
   from teach_form_responses r join teach_forms f on f.id=r.form_id left join orders o on o.id=r.order_id
   where f.teacher_id=${teacher} and f.id=${id}::uuid order by r.created_at desc,r.id
  `.execute(db);
  return new Response(responseCsv(rows),{headers:{"Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","Content-Disposition":'attachment; filename="responses-'+id+'.csv"',"X-Content-Type-Options":"nosniff"}});
 }catch(e){return failure(e)}
}