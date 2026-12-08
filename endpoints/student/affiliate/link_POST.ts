import superjson from "superjson";
import { nanoid } from "nanoid";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { affiliateCatalogue } from "../../../helpers/affiliateCatalogue";
import { schema } from "./link_POST.schema";
export async function handle(request:Request):Promise<Response>{
 try{
  const {user,teacherRole,effectiveTeacherId}=await getServerUserSession(request);
  if(user.role!=="student" && (user.role!=="teacher" || teacherRole!=="owner" || effectiveTeacherId!==user.id)) return new Response(superjson.stringify({error:"Student or teacher owner account required"}),{status:403});
  const {kind,id}=schema.parse(superjson.parse(await request.text()));
  const product=await affiliateCatalogue.find(kind,id,user.role==="teacher"?user.id:undefined);
  if(!product) return new Response(superjson.stringify({error:"Product is not eligible"}),{status:404});
  await db.insertInto("affiliateLinks").values({code:nanoid(24),studentId:user.id,ownerRole:user.role,productKind:kind,productId:id,title:product.title})
   .onConflict(oc=>oc.columns(["studentId","productKind","productId"]).doNothing()).execute();
  const link=await db.selectFrom("affiliateLinks").select("code").where("studentId","=",user.id).where("ownerRole","=",user.role).where("productKind","=",kind).where("productId","=",id).executeTakeFirstOrThrow();
  return new Response(superjson.stringify({code:link.code,url:affiliateCatalogue.linkUrl(link.code)}),{headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Affiliate link generation failed",e);return new Response(superjson.stringify({error:"Unable to generate a link. Please sign in and try again."}),{status:400});}
}