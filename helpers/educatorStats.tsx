import { db } from "./db";
export async function educatorStats(id:number) {
 const row=await db.selectFrom("educatorBadgeStats").select(["studentCount","peakCount","highestBadge"]).where("teacherId","=",id).executeTakeFirst();
 return {count:row?.studentCount??0,peak:row?.peakCount??0,level:row?.highestBadge??null};
}