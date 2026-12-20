import {z} from "zod";
export const kinds={short:"Short answer",long:"Paragraph",email:"Email",phone:"Mobile number",number:"Number",date:"Date",radio:"Single choice",select:"Dropdown",multi:"Checkboxes"};
export type Kind=keyof typeof kinds;
export const choices=(k:Kind)=>["radio","select","multi"].includes(k);
const field=z.object({id:z.string().regex(/^[a-zA-Z0-9-]{1,45}$/),label:z.string().trim().min(1,"Enter a question").max(180),kind:z.enum(Object.keys(kinds) as [Kind,...Kind[]]),required:z.boolean(),options:z.array(z.string().trim().min(1,"Remove blank choices").max(120)).max(60)});
export const fieldsSchema=z.array(field).min(1).max(50).refine(fs=>new Set(fs.map(f=>f.id)).size===fs.length,"Question IDs must be unique").refine(fs=>fs.every(f=>!choices(f.kind)||(f.options.length>=2&&new Set(f.options).size===f.options.length)),"Add at least two different options and remove duplicates");
export type Field=z.infer<typeof field>;
export const answersSchema=z.record(z.string().max(45),z.union([z.string().max(3000),z.array(z.string().max(120)).max(60)]));
export type Answers=Record<string,string|string[]>;
export function validate(fields:Field[],input:Answers){
 const out:Answers={};
 if(Object.keys(input).some(key=>!fields.some(f=>f.id===key)))throw Error("The questions changed. Reload this form.");
 for(const f of fields){
   const raw=Object.hasOwn(input,f.id)?input[f.id]:undefined;
   const a=typeof raw==="string"?raw.trim():raw;
   if(!a||!a.length){if(f.required)throw Error("Please answer “"+f.label+"”.");continue}
   let valid=true;
   if(f.kind==="multi")valid=Array.isArray(a)&&new Set(a).size===a.length&&a.every(v=>f.options.includes(v));
   else if(typeof a!=="string")valid=false;
   else if(choices(f.kind))valid=f.options.includes(a);
   else if(f.kind==="email")valid=z.string().email().safeParse(a).success;
   else if(f.kind==="phone")valid=/^\+?\d{7,15}$/.test(a.replace(/[ ()-]/g,""));
   else if(f.kind==="number")valid=/^-?\d+(\.\d+)?$/.test(a)&&Number.isFinite(Number(a));
   else if(f.kind==="date")valid=/^\d{4}-\d\d-\d\d$/.test(a)&&!isNaN(Date.parse(a))&&new Date(a).toISOString().startsWith(a);
   else valid=a.length<=(f.kind==="long"?3000:300);
   if(!valid)throw Error("Check your answer for “"+f.label+"”.");
   out[f.id]=a;
 }
 return out;
}
export async function formApi<T>(path:string,body:unknown):Promise<T>{
 const res=await fetch("/_api/"+path,{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json"},cache:"no-store"});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||"Unable to load the form.");
 return result;
}
export type FormDefinition={promote?:boolean;coverKey?:string|null;coverUrl?:string|null;id:string;version:number;title:string;description:string;fields:Field[];amount:number;published:boolean};
export type Summary=FormDefinition&{responses:number;pending:number};
export type Submission={id:string;created:string;fields:Field[];answers:Answers;amount:number;status:string;order:number|null};
export function blankField(label="",kind:Kind="short"):Field{
 return {id:crypto.randomUUID(),kind,label,required:true,options:choices(kind)?["",""]:[]};
}
export const rupees=(n:number)=>n?n.toLocaleString("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:0}):"Free";