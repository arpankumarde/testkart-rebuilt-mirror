import { db } from "../../helpers/db";
import { schema, type OutputType } from "./badges_POST.schema";
export async function handle(request:Request){
 const input=schema.safeParse(await request.json().catch(()=>null));
 if(!input.success)return new Response(null,{status:400});
 const live:number[]=[],ids:number[]=[],slugs:string[]=[];
 for(const key of input.data.keys){
  if(/^l:[1-9]\d{0,9}$/.test(key)&&Number(key.slice(2))<=2147483647)live.push(Number(key.slice(2)));
  if(/^i:[1-9]\d{0,9}$/.test(key)&&Number(key.slice(2))<=2147483647)ids.push(Number(key.slice(2)));
  if(key.startsWith("s:"))slugs.push(key.slice(2));
 }
 const out:OutputType={};
 if(ids.length||slugs.length){
 const rows=await db.selectFrom("teachers as t").innerJoin("educatorBadgeStats as b","b.teacherId","t.id")
 .select(["t.id","t.slug","b.highestBadge"]).where("t.isActive","=",true)
 .where(eb=>eb.or([eb("t.id","in",ids.length?ids:[-1]),eb("t.slug","in",slugs.length?slugs:[""])]))
 .execute();
 for(const row of rows)if(row.highestBadge){
 if(ids.includes(row.id))out["i:"+row.id]=row.highestBadge;
 if(row.slug&&slugs.includes(row.slug))out["s:"+row.slug]=row.highestBadge;
 }
 }
 if(live.length){
 const tests=await db.selectFrom("liveTests as l").innerJoin("teachers as t","t.id","l.teacherId").innerJoin("educatorBadgeStats as b","b.teacherId","t.id").select(["l.id","b.highestBadge"]).where("l.id","in",live).where("t.isActive","=",true).where("l.isActive","=",true).execute();
 for(const test of tests)if(test.highestBadge)out["l:"+test.id]=test.highestBadge;
 }
 return Response.json(out);
}