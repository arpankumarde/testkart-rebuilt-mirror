import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { updateAccount } from "../../helpers/accountRows";
import { schema,profileAddress } from "./invoice-profile_POST.schema";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import superjson from "superjson";
import {sql} from "kysely";

const reply=(data:unknown,status=200)=>new Response(superjson.stringify(data),{status,headers:{"Content-Type":"application/json"}});
export async function handle(request:Request){
  try{
    const {user,teacherRole,effectiveTeacherId:id,impersonatorAdminId}=await getServerUserSession(request);
    if(user.role!=="teacher" || teacherRole==="manager" || impersonatorAdminId || id!==user.id)
      return reply({error:"Only the teacher account owner can confirm billing details."},403);
    const parsed=schema.safeParse(superjson.parse(await request.text()));
    if(!parsed.success)return reply({error:parsed.error.issues[0].message},400);
    const v=parsed.data;
    const saved=await db.transaction().execute(async trx=>{
      const teacher=await trx.selectFrom("teachers").select(["id","email","mobileNumber"]).where("id","=",id).forUpdate().executeTakeFirstOrThrow();
      const bank=await trx.selectFrom("teacherBankDetails").select("id").where("teacherId","=",id)
        .where("verificationStatus","=","verified").where("invoiceIdentityVerifiedAt","is not",null)
        .where(sql<boolean>`tk_verified_invoice_party(teacher_id) is not null`).executeTakeFirst();
      if(bank)return false;
      const values={legalName:v.legalName,lineOne:v.lineOne,lineTwo:v.lineTwo,city:v.city,state:v.state,pinCode:v.pinCode,gstRegistered:v.registration==="registered",gstin:v.gstin||null,confirmedAt:new Date()};
      await trx.insertInto("teacherInvoiceProfiles").values({teacherId:id,...values}).onConflict(oc=>oc.column("teacherId").doUpdateSet(values)).execute();
      await updateAccount(trx,"teacher",id,{billingDetails:{name:v.legalName,address:profileAddress(v),country:"India",state:v.state,gstin:values.gstin,email:teacher.email||"",phone:teacher.mobileNumber||""},updatedAt:new Date()});
      return true;
    });
    return saved ? reply({success:true}) : reply({error:"Your verified billing details are already active. Update them under Bank details."},409);
  }catch(err){
    if(err instanceof NotAuthenticatedError)return reply({error:"Sign in again."},401);
    return reply({error:"Unable to save billing details. Check your details and retry."},400);
  }
}