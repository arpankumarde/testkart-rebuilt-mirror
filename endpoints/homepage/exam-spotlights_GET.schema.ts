import superjson from "superjson";
import { z } from "zod";
import type { SpotlightExam } from "../../helpers/homepageExamSpotlight";
export const schema=z.object({});
export type InputType=z.infer<typeof schema>;
export type OutputType={exams:SpotlightExam[]};
export async function getHomepageExamSpotlights():Promise<OutputType>{
 const res=await fetch("/_api/homepage/exam-spotlights");
 if(!res.ok) throw new Error("Could not load exam spotlights");
 return superjson.parse<OutputType>(await res.text());
}