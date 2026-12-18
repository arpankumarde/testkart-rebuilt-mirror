import { db } from "./db";
import { readAffiliateVisitToken } from "./affiliateVisitToken";
/** Validate opaque referral token (web cookie or app header) before storing it; invalid or expired tokens never block checkout. */
export async function affiliateOrderVisit(request: Request, buyerId: number, executor: typeof db) {
 const token = readAffiliateVisitToken(request);
 if (!token) return {};
 try {
   const visit = await executor.selectFrom("affiliateVisits").innerJoin("affiliateLinks","affiliateLinks.code","affiliateVisits.linkCode").select("affiliateVisits.token")
     .where("affiliateVisits.token","=",token).where("affiliateVisits.clickedAt",">",new Date(Date.now()-30*86400000))
     .where("affiliateLinks.studentId","!=",buyerId).executeTakeFirst();
   return visit ? {affiliateVisitToken:visit.token} : {};
 } catch (error) { console.warn("Affiliate attribution unavailable",error); return {}; }
}