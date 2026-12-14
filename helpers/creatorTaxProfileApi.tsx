import {z} from "zod";
import superjson from "superjson";
export const creatorTaxProfileSchema=z.object({teacherId:z.number().int().positive(),productKind:z.enum(["course","digital_product","mock_test","bundle"]),productId:z.number().int().positive(),supplierGstin:z.string().length(15),documentType:z.enum(["tax_invoice","bill_of_supply"]),hsnSac:z.string().regex(/^\d{4,8}$/),rateBps:z.number().int().min(0).max(10000),confirmed:z.literal(true)}).refine(x=>x.documentType==="tax_invoice"||x.rateBps===0,"Bill of supply must have zero GST.");
export type CreatorTaxProfileInput=z.infer<typeof creatorTaxProfileSchema>;
export type CreatorTaxProduct={teacher_id:number;teacher_name:string;product_kind:CreatorTaxProfileInput["productKind"];product_id:number;title:string;gstin:string;document_type:CreatorTaxProfileInput["documentType"]|null;hsn_sac:string|null;rate_bps:number|null};
export async function getCreatorTaxProducts(search:string){
 const response=await fetch("/_api/admin/finance/creator-tax-profiles?search="+encodeURIComponent(search),{credentials:"same-origin"});
 const data=superjson.parse<{rows:CreatorTaxProduct[];error?:string}>(await response.text());
 if(!response.ok)throw new Error(data.error||"Could not load products");
 return data.rows;
}
export async function saveCreatorTaxProduct(input:CreatorTaxProfileInput){
 const response=await fetch("/_api/admin/finance/creator-tax-profiles",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:superjson.stringify(creatorTaxProfileSchema.parse(input))});
 const data=superjson.parse<{error?:string;success?:boolean}>(await response.text());
 if(!response.ok)throw new Error(data.error||"Could not save classification");
 return data;
}