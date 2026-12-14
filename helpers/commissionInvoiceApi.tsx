import superjson from "superjson";
import { z } from "zod";
import type { CommissionList, TeacherInvoiceList } from "./commissionInvoiceTypes";
export const listSchema=z.object({view:z.enum(["pending","issued","subscriptions","creator-sales","pdf","subscription-pdf","creator-pdf"]).default("issued"),page:z.coerce.number().int().min(1).max(10000).default(1),id:z.coerce.number().int().positive().optional()});
export const issueSchema=z.object({orderId:z.number().int().positive(),teacherId:z.number().int().positive(),sac:z.string().regex(/^\d{6}$/,"Enter the accountant-approved six-digit SAC."),reviewed:z.literal(true),expectedCommissionPaise:z.number().int().positive().safe(),expectedBilling:z.string().max(2000)});
export type IssueInput=z.infer<typeof issueSchema>;
export const params=(request:Request)=>{const p=new URL(request.url).searchParams;return listSchema.parse({view:p.get("view")??undefined,page:p.get("page")??undefined,id:p.get("id")??undefined});};
export const json=(data:unknown,status=200)=>new Response(superjson.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
export const pdfResponse=(buffer:Buffer,number:string)=>new Response(new Uint8Array(buffer).buffer,{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="invoice-'+number.replace(/[^a-zA-Z0-9-]/g,"-")+'.pdf"',"Cache-Control":"private, no-store"}});
export async function listInvoices(admin:boolean,view:"pending"|"issued"|"subscriptions"|"creator-sales",page:number){
  const r=await fetch((admin?"/_api/admin/finance/invoices":"/_api/teacher/invoices")+"?view="+view+"&page="+page,{credentials:"same-origin"});
  if(!r.ok)throw new Error(superjson.parse<{error:string}>(await r.text()).error);
  return superjson.parse<CommissionList & Partial<TeacherInvoiceList>>(await r.text());
}
export async function issueInvoice(input:IssueInput){
  const r=await fetch("/_api/admin/finance/invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:superjson.stringify(issueSchema.parse(input)),credentials:"same-origin"});
  const data=superjson.parse<{id:number;invoiceNumber:string;error?:string}>(await r.text());
  if(!r.ok)throw new Error(data.error||"Unable to issue invoice");
  return data;
}
export async function downloadInvoice(admin:boolean,id:number,number:string,subscription:boolean|"creator"=false){
  const r=await fetch((admin?"/_api/admin/finance/invoices":"/_api/teacher/invoices")+"?view="+(subscription==="creator"?"creator-pdf":subscription?"subscription-pdf":"pdf")+"&id="+id,{credentials:"same-origin"});
  if(!r.ok)throw new Error(superjson.parse<{error:string}>(await r.text()).error);
  if(!r.headers.get("Content-Type")?.includes("application/pdf"))throw new Error("PDF unavailable");
  const url=URL.createObjectURL(await r.blob());const a=document.createElement("a");a.href=url;a.download="invoice-"+number.replace(/[^a-zA-Z0-9-]/g,"-")+".pdf";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
