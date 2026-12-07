import { db } from "./db";
/** Validate opaque referral token before storing it; invalid or expired cookies never block checkout. */
export async function affiliateOrderVisit(request: Request, buyerId: number, executor: typeof db) {
 const token = /(?:^|;\s*)tk_aff_visit=([A-Za-z0-9_-]{24,64})(?:;|$)/.exec(request.headers.get("cookie") || "")?.[1];
 if (!token) return {};
 try {
   const visit = await executor.selectFrom("affiliateVisits").innerJoin("affiliateLinks","affiliateLinks.code","affiliateVisits.linkCode").select("affiliateVisits.token")
     .where("affiliateVisits.token","=",token).where("affiliateVisits.clickedAt",">",new Date(Date.now()-30*86400000))
     .where("affiliateLinks.studentId","!=",buyerId).executeTakeFirst();
   return visit ? {affiliateVisitToken:visit.token} : {};
 } catch (error) { console.warn("Affiliate attribution unavailable",error); return {}; }
}