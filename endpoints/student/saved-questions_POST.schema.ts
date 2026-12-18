import { z } from "zod";
import type { QuestionData } from "../../helpers/questionAnswerTypes";
const id=z.number().int().positive();
export const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("ids")}),
 z.object({action:z.literal("set"),id,saved:z.boolean()}),
 z.object({action:z.literal("list"),exam:z.string(),page:z.number().int().min(0).max(100000)})
]);
export type InputType=z.infer<typeof schema>;
export type SavedQuestion=QuestionData & {exam:string;series:string;paper:string;correctOption:string|null;correctOptions:string[]|null;numericalAnswer:string|number|null;explanation:string|null};
export type OutputType={ids:number[],rows:SavedQuestion[],exams:string[],more:boolean};
export async function savedQuestions(input:InputType):Promise<OutputType>{
 const r=await fetch("/_api/student/saved-questions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
 if(!r.ok) throw new Error("Could not update saved questions.");
 return r.json();
}