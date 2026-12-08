import { db } from "../../helpers/db";
import { nanoid } from "nanoid";
import { affiliateCatalogue } from "../../helpers/affiliateCatalogue";
import { getServerSessionOrThrow, NotAuthenticatedError } from "../../helpers/getSetServerSession";
export async function handle(request: Request): Promise<Response> {
 const ref = new URL(request.url).searchParams.get("ref") ?? "";
 if (!/^[A-Za-z0-9_-]{16,64}$/.test(ref)) return new Response("Invalid referral link",{status:404});
 const link = await db.selectFrom("affiliateLinks").selectAll().where("code","=",ref).executeTakeFirst();
 if (!link) return new Response("Referral link not found",{status:404});
 const product = await affiliateCatalogue.find(link.productKind,link.productId,link.ownerRole==="teacher"?link.studentId:undefined);
 if (!product) return new Response("This product is no longer available for referral.",{status:404});
 // Signed-in owners may open the product normally, but never register their own click.
 // Anonymous visitors are checked against the link owner again when they sign in and buy.
 try {
   const session=await getServerSessionOrThrow(request);
   const ownerSession=await db.selectFrom("sessions").select("id").where("id","=",session.id).where("userId","=",link.studentId).executeTakeFirst();
   if(ownerSession) return new Response(null,{status:302,headers:{Location:affiliateCatalogue.path(product),"Cache-Control":"private, no-store","Set-Cookie":"tk_aff_visit=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"}});
 } catch(error) {
   if(!(error instanceof NotAuthenticatedError)) {
     // A session-check failure must not generate a potentially invalid referral.
     return new Response(null,{status:302,headers:{Location:affiliateCatalogue.path(product),"Cache-Control":"private, no-store"}});
   }
 }
 const old = /(?:^|;\s*)tk_aff_visit=([A-Za-z0-9_-]{24,64})(?:;|$)/.exec(request.headers.get("cookie") || "")?.[1];
 const recent = old ? await db.selectFrom("affiliateVisits").select("token").where("token","=",old).where("linkCode","=",ref).where("clickedAt",">",new Date(Date.now()-30*60000)).executeTakeFirst() : null;
 const token = recent?.token ?? nanoid(36);
 if (!recent) await db.insertInto("affiliateVisits").values({token,linkCode:ref}).execute();
 return new Response(null,{status:302,headers:{Location:affiliateCatalogue.path(product),"Cache-Control":"private, no-store","Set-Cookie":"tk_aff_visit="+token+"; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax"}});
}