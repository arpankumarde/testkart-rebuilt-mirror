import type { TDocumentDefinitions } from "pdfmake/interfaces";
import { getRobotoFonts } from "./robotoPdfFonts";
import { SCRIPT_FONT_CONFIG, detectScripts } from "./invoiceScriptConfig";

export function invoiceDay(value:Date|string|null|undefined){
 if(!value)return "Unavailable";
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return "Unavailable";
 return date.toLocaleDateString("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric"});
}
type Face=Awaited<ReturnType<typeof getRobotoFonts>>;
const cache=new Map<string,Promise<Face>>();
async function download(url:string){
 const r=await fetch(url,{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error("Could not load invoice font");
 return Buffer.from(await r.arrayBuffer());
}
function loadFace(script:string){
 const config=SCRIPT_FONT_CONFIG[script];
 if(!cache.has(script)){
  const request=Promise.all([download(config.regularUrl),download(config.boldUrl)])
    .then(([normal,bold])=>({normal,bold,italics:normal,bolditalics:bold}))
    .catch(err=>{cache.delete(script);throw err});
  cache.set(script,request);
 }
 return cache.get(script)!;
}
// Preserve shaping across conjuncts, marks and joiners. Leave Latin runs in Roboto.
export function invoiceRuns(value:string){
 const parts:{text:string;font:string}[]=[];
 for(const ch of value){
  const last=parts[parts.length-1];
  const key=detectScripts(ch).values().next().value;
  const font=key?SCRIPT_FONT_CONFIG[key]?.fontName??"Roboto":/[\u200c\u200d]/.test(ch)&&last?last.font:"Roboto";
  if(last?.font===font)last.text+=ch;
  else parts.push({text:ch,font});
 }
 return parts;
}
export async function invoiceFonts(def:TDocumentDefinitions){
 const fonts:Record<string,Face>={Roboto:await getRobotoFonts()};
 const needed=new Set<string>();
 function visit(node:any):any {
  if(typeof node==="string"){
   const scripts=detectScripts(node);
   if(!scripts.size)return node;
   scripts.forEach(s=>needed.add(s));
   return {text:invoiceRuns(node)};
  }
  if(Array.isArray(node))return node.map(visit);
  if(!node || typeof node!=="object")return node;
  if(typeof node.text==="string"){
   const v=visit(node.text);
   if(typeof v!=="string")node.text=v.text;
  }else if(Array.isArray(node.text))node.text=node.text.map(visit);
  for(const k of ["columns","stack","ul","ol"])if(node[k])node[k]=visit(node[k]);
  if(node.table?.body)node.table.body=visit(node.table.body);
  return node;
 }
 def.content=visit(def.content);
 await Promise.all([...needed].map(async s=>{fonts[SCRIPT_FONT_CONFIG[s].fontName]=await loadFace(s)}));
 return fonts;
}