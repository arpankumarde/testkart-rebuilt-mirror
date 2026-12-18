// floot:external
import {registrationProblem,eventPhoneOf} from "../../helpers/storeEvents";
import {db} from "../../helpers/db";
import {sql} from "kysely";
import {nanoid} from "nanoid";
import {createHash} from "crypto";
import {schema,type OutputType} from "./respond_POST.schema";
import {getServerUserSession} from "../../helpers/getServerUserSession";
import {getClientIp} from "../../helpers/getClientIp";
import {StoreRefusal} from "../../helpers/teacherStore";
import {formFee,failure,live,readBody,reply} from "../../helpers/teachFormServer";
import {validate,type Field} from "../../helpers/teachForms";
import {PAYU_MODE} from "../../helpers/_publicConfigs";
import {sanitizePayuText} from "../../helpers/sanitizePayuText";
import {getOrderAttribution} from "../../helpers/getOrderAttribution";
import {getOrderClientInfo} from "../../helpers/orderClientInfo";
import {getSubmissionClientInfo} from "../../helpers/submissionClientInfo";
import {verifyTeachAppCall} from "../../helpers/teachAppSignature";

/** A teacher's form on their own website. Only TeachApp's signed calls for that store are answered. testkart.in/forms is for Testkart's own admin-made forms, never these. */
export async function handle(request:Request){
 try{
 const call=await verifyTeachAppCall(request);
 if(!call?.storeId)throw new StoreRefusal("This form is only available on the teacher's website.",403);
 const body=await readBody(request);
 const input=schema.parse(body?.json??body);
 if(input.action==="receipt"){
 const {user}=await getServerUserSession(request);
 if(user.role!=="student")throw new StoreRefusal("Sign in as the student who paid.",403);
 const r=await db.selectFrom("teachFormResponses as r").innerJoin("orders as o","r.orderId","o.id").select("o.status")
 .where("r.formId","=",input.id).where("r.id","=",input.receipt).where("r.studentId","=",user.id).executeTakeFirst();
 if(!r)throw new StoreRefusal("Response not found.",404);
 if(r.status==="completed"){
   const f=await db.selectFrom("teachForms").select("eventId").where("id","=",input.id).executeTakeFirst();
   if(f?.eventId){
    const receipt=await db.selectFrom("storeEventRegistrations as er").innerJoin("storeEvents as ev","ev.id","er.eventId")
     .innerJoin("teachFormResponses as fr","fr.orderId","er.orderId").select(["ev.joinUrl","ev.venue","ev.published"])
     .where("fr.id","=",input.receipt).where("er.studentId","=",user.id).where("er.eventId","=",f.eventId).executeTakeFirst();
    if(!receipt)return reply({status:"review"});
    return reply({status:"registered",joinUrl:receipt.published?receipt.joinUrl:null,venue:receipt.venue});
   }
 }
 return reply({status:r.status});
 }
 const f=await db.selectFrom("teachForms").selectAll().where("id","=",input.id).where("published","=",true).executeTakeFirst();
 if(!f)throw new StoreRefusal("This form is closed or unavailable.",404);
 const own=await db.selectFrom("stores").select("id").where("id","=",call.storeId).where("teacherId","=",f.teacherId).executeTakeFirst();
 if(!own)throw new StoreRefusal("This form is closed or unavailable.",404);
 const store=await live(f.teacherId),amount=Number(f.amount),fields=f.fields as unknown as Field[];
 if(input.action==="read")return reply({form:{id:f.id,coverUrl:f.coverUrl,title:f.title,description:f.description,version:f.version,published:true,fields,amount},host:store.host,event:!!f.eventId} satisfies OutputType);
 if(f.version!==input.version)throw new StoreRefusal("This form changed. Reload and check the questions and fee.",409);
 let answers;
 try{answers=validate(fields,input.answers)}catch(e){throw new StoreRefusal((e as Error).message,400)}
 const student=amount?(await getServerUserSession(request)).user:null;
 if(amount&&student?.role!=="student")throw new StoreRefusal("Please sign in with a student account.",403);
 const key=process.env.PAYU_MERCHANT_KEY,salt=process.env.PAYU_MERCHANT_SALT;
 if(amount&&(!key||!salt||PAYU_MODE!=="production"))throw new StoreRefusal("Payment service unavailable.",503);
 const ip=getClientIp(request);
 const source=createHash("sha256").update(f.id+"|"+(student?.id??ip??"guest")).digest("hex");
 const result=await db.transaction().execute(async trx=>{
 if(f.eventId){
   if(!student||!amount)throw new StoreRefusal("Please sign in to register.",403);
   const event=await trx.selectFrom("storeEvents").selectAll().where("id","=",f.eventId).where("published","=",true).forUpdate().executeTakeFirst();
   if(!event)throw new StoreRefusal("This event is not available.",409);
   const phone=eventPhoneOf(String(answers.phone));
   if(!phone||String(answers.name).length<2||String(answers.name).length>100||String(answers.email).length>254)throw new StoreRefusal("Check your name, email and phone number.",400);
   answers.phone=phone;
   const {rows:[seats]}=await sql<{taken:number;mine:boolean;waiting:boolean;review:boolean}>`
    with registered as (select student_id from store_event_registrations where event_id=${event.id}),
    attempts as (select r.student_id,r.request_key,o.status,r.created_at from teach_form_responses r join orders o on r.order_id=o.id where r.form_id=${f.id}::uuid and o.refunded_at is null),
    held as (select * from attempts where status='pending' and created_at>now()-interval '15 minutes')
    select exists(select 1 from registered where student_id=${student.id}) as mine,
      exists(select 1 from held where student_id=${student.id} and request_key<>${input.requestKey}::uuid) as waiting,
      exists(select 1 from attempts where student_id=${student.id} and status='completed') as review,
      ((select count(*) from registered)+(select count(distinct student_id) from held where student_id<>${student.id}))::int as taken`.execute(trx);
   if(seats.mine)throw new StoreRefusal("You are already registered. Open the event on the teacher’s website to see your registration.",409);
   if(seats.review)throw new StoreRefusal("Your payment needs review. Please contact the teacher before paying again.",409);
   if(seats.waiting)throw new StoreRefusal("You have a payment in progress. Finish it or wait 15 minutes before retrying.",409);
   const problem=registrationProblem(event,seats.taken);
   if(problem)throw new StoreRefusal(problem,409);
 }
 const current=await trx.selectFrom("teachForms").select("version").where("id","=",f.id).where("published","=",true).forUpdate().executeTakeFirst();
 if(current?.version!==input.version)throw new StoreRefusal("Reload this form to see the latest version.",409);
 const prior=await trx.selectFrom("teachFormResponses").select(["id","orderId","studentId","version","createdAt"]).where("formId","=",f.id).where("requestKey","=",input.requestKey).executeTakeFirst();
 if(prior){
 if(f.eventId&&Date.now()-new Date(prior.createdAt).getTime()>=900000)throw new StoreRefusal("Your seat hold ended. Reload to check availability.",409);
 if(prior.studentId!==(student?.id??null)||prior.version!==f.version)throw new StoreRefusal("Start a new response.",409);
 if(!prior.orderId)return {status:"free"};
 const old=await trx.selectFrom("orders").select(["paymentTransactionId","status"]).where("id","=",prior.orderId).executeTakeFirstOrThrow();
 return {status:old.status,txnid:old.paymentTransactionId,receipt:prior.id};
 }
 const n=await trx.selectFrom("teachFormResponses").select(eb=>eb.fn.countAll().as("n")).where("formId","=",f.id).where("sourceKey","=",source).where("createdAt",">",new Date(Date.now()-600000)).executeTakeFirstOrThrow();
 if(Number(n.n)>=(ip||student?10:100))throw new StoreRefusal("Too many attempts. Try again in ten minutes.",429);
 let orderId:number|null=null;
 const txnid="form-"+nanoid(18);
 if(student){
 const rate=await formFee(f.teacherId,trx);
 const site=await trx.selectFrom("stores").select("id").where("teacherId","=",f.teacherId).where("status","=","active").executeTakeFirstOrThrow();
 const order=await trx.insertInto("orders").values({...getOrderClientInfo(request),...getOrderAttribution(request),userId:student.id,storeId:site.id,status:"pending",totalAmount:amount.toFixed(2),paymentMethod:"payu",paymentTransactionId:txnid,platformFeePercentage:rate.toFixed(2)}).returning("id").executeTakeFirstOrThrow();
 orderId=order.id;
 }
 const saved=await trx.insertInto("teachFormResponses").values({
  ...getSubmissionClientInfo(request),formId:f.id,formTitle:f.title,version:f.version,sourceKey:source,
  fields:sql`${JSON.stringify(fields)}::text::jsonb`,answers:sql`${JSON.stringify(answers)}::text::jsonb`,
  amount,requestKey:input.requestKey,orderId,studentId:student?.id??null
 }).returning("id").executeTakeFirstOrThrow();
 return {status:amount?"pending":"free",txnid,receipt:saved.id};
 });
 const txnid=result.txnid;
 if(!student||!txnid||result.status!=="pending"||!key||!salt)return reply({status:result.status});
 const price=amount.toFixed(2),firstname=sanitizePayuText(student.displayName||"Student")||"Student";
 const email=student.email||student.mobileNumber+"@mail.testkart.in",productinfo=sanitizePayuText(f.title).slice(0,90).trim()||"Form registration";
 const hash=createHash("sha512").update([key,txnid,price,productinfo,firstname,email,...Array(10).fill(""),salt].join("|")).digest("hex");
 const callback="https://testkart.in/_api/payment/payu/callback";
 return reply({receipt:result.receipt,checkout:{url:"https://secure.payu.in/_payment",params:{key,txnid,amount:price,productinfo,firstname,email,phone:student.mobileNumber||"",surl:callback,furl:callback,hash}}});
 }catch(e){return failure(e)}
}