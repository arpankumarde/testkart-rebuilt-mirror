import {db} from "../../../helpers/db";
import {sql} from "kysely";
import type {Settlement} from "./payu-settlements_GET.schema";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
import {schema} from "./payu-settlements_GET.schema";
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
export async function handle(request:Request){
  try{
    const admin=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(admin.permissions,["payu_settlements"]))return reply({error:"PayU settlements access required."},403);
  }catch{return reply({error:"Sign in as an administrator."},401)}
  const input=schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!input.success)return reply({error:"Invalid settlement dates or page."},400);
  const {from,to}=input.data;
  const {rows}=await sql<{report:Settlement}>`select report from payu_saved_transfers where settled_day between ${from}::date and ${to}::date order by report->>'date' desc`.execute(db);
  const {rows:[meta]}=await sql<{synced:Date|null;complete:boolean}>`select max(synced_at) as synced,count(*)=(${to}::date-${from}::date+1) as complete from payu_report_days where day between ${from}::date and ${to}::date`.execute(db);
  return reply({rows:rows.map(r=>r.report),more:false,test:false,...meta});
}