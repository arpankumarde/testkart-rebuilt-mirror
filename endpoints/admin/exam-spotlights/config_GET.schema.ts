import { z } from "zod";
import superjson from "superjson";
import type { SpotlightConfig,SpotlightExam } from "../../../helpers/homepageExamSpotlight";
export const schema=z.object({});
export type InputType=z.infer<typeof schema>;
export type OutputType={selected:SpotlightConfig[];exams:SpotlightExam[]};
export async function getAdminExamSpotlights():Promise<OutputType>{
 const res=await fetch("/_api/admin/exam-spotlights/config",{cache:"no-store"});
 if(!res.ok)throw new Error("Could not load spotlight configuration");
 return superjson.parse<OutputType>(await res.text());
}