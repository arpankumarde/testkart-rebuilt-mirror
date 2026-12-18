import { z } from "zod";
export const schema = z.object({});
export type OutputType = {count:number;peak:number};
export async function getBadgeProgress():Promise<OutputType>{
 const response=await fetch("/_api/teacher/badge-progress",{cache:"no-store"});
 if(!response.ok) throw new Error("Unable to load badges");
 return response.json();
}