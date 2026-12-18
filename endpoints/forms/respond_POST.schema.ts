import {z} from "zod";
import {answersSchema,type FormDefinition} from "../../helpers/teachForms";
const id=z.string().uuid();
export const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("read"),id}),
 z.object({action:z.literal("receipt"),id,receipt:id}),
 z.object({action:z.literal("submit"),id,version:z.number().int(),requestKey:id,answers:answersSchema,consent:z.literal(true),website:z.literal("")}).strict()
]);
export type OutputType={form?:FormDefinition;host?:string;event?:boolean;joinUrl?:string|null;venue?:string|null;status?:string;receipt?:string;checkout?:{url:string;params:Record<string,string>}};