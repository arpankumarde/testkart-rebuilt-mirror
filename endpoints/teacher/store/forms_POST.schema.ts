import {z} from "zod";
import {fieldsSchema,type Summary,type Submission} from "../../../helpers/teachForms";
export const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}),
 z.object({action:z.literal("promote"),id:z.string().uuid(),promote:z.boolean()}),
 z.object({action:z.literal("responses"),id:z.string().uuid(),page:z.number().int().min(1).max(100000)}),
 z.object({action:z.literal("save"),coverKey:z.string().min(1).max(300).nullable().optional(),id:z.string().uuid().optional(),version:z.number().int().nonnegative(),title:z.string().trim().min(1,"Enter a form title").max(140),description:z.string().trim().max(2000),fields:fieldsSchema,amount:z.number().min(0).max(99999).refine(n=>n===0||n>=1&&Number(n.toFixed(2))===n,"Enter ₹1 to ₹99,999 or choose Free."),published:z.boolean()})
]);
export type OutputType={forms:Summary[];rate:number}|{rows:Submission[];more:boolean}|{id:string};