import {z} from "zod";
export const schema=z.object({teacherId:z.coerce.number().int().positive(),offset:z.coerce.number().int().nonnegative().max(2147483647)});
export type InputType=z.infer<typeof schema>;
export type PublicReview={id:number;rating:number;body:string;author:string;posted:string|null;kind:string;title:string};
export type OutputType={items:PublicReview[];total:number};
export async function getExpertReviews(input:InputType):Promise<OutputType>{
 const {teacherId,offset}=schema.parse(input);
 const response=await fetch("/_api/experts/reviews?teacherId="+teacherId+"&offset="+offset);
 if(!response.ok)throw new Error("Could not load reviews");
 return response.json();
}