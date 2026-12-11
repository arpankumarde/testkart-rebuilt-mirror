import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { schema } from "./config_POST.schema";
export async function handle(request:Request):Promise<Response>{
 try{
  const admin=await getAdminServerSessionOrThrow(request);
  if(!hasAdminModule(admin.permissions,["catalogue"]))return new Response(superjson.stringify({error:"Forbidden"}),{status:403});
  const {exams}=schema.parse(superjson.parse(await request.text()));
  await db.transaction().execute(async trx=>{
   await sql`SELECT pg_advisory_xact_lock(83610231)`.execute(trx);
   if(exams.length){
    const found=await trx.selectFrom("exams").select("id").where("id","in",exams.map(e=>e.examId)).execute();
    if(found.length!==exams.length)throw new Error("One or more exams no longer exist. Refresh and try again.");
   }
   await sql`DELETE FROM homepage_exam_spotlights`.execute(trx);
   if(exams.length)await sql`INSERT INTO homepage_exam_spotlights(exam_id,position,enabled,starts_on,ends_on) VALUES
     ${sql.join(exams.map((e,i)=>sql`(${e.examId},${i},${e.enabled},${e.startsOn}::date,${e.endsOn}::date)`))}`.execute(trx);
  });
  return new Response(superjson.stringify({success:true}));
 }catch(error){console.error("Saving exam spotlights",error);return new Response(superjson.stringify({error:error instanceof Error?error.message:"Unable to save spotlights"}),{status:400});}
}