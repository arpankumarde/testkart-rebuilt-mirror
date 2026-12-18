import type {Submission,Field} from "./teachForms";
const key=(f:Field)=>JSON.stringify([f.id,f.label,f.kind]);
function cell(raw:unknown){
 let value=String(raw??"");
 if(/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(value))value="'"+value;
 return '"'+value.replaceAll('"','""')+'"';
}
const line=(a:unknown[])=>a.map(cell).join(",")+"\r\n";
const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata",dateStyle:"short",timeStyle:"medium"});
export function responseCsv(rows:Submission[]){
 const cols=new Map<string,string>();
 const names=["Submitted (IST)","Status","Form fee (INR)","Order ID","Response ID"];
 const used=new Set(names);
 for(const r of rows)for(const f of r.fields){
  if(cols.has(key(f)))continue;
  let title=f.label,n=2;
  while(used.has(title))title=f.label+" ("+(n++)+")";
  used.add(title);cols.set(key(f),title);
 }
 const parts=["\uFEFF",line([...names,...cols.values()])];
 for(const r of rows){
  const values=new Map(r.fields.map(f=>[key(f),r.answers[f.id]]));
  parts.push(line([date.format(new Date(r.created)),r.status,Number(r.amount).toFixed(2),r.order,r.id,...Array.from(cols.keys(),k=>{
    const answer=values.get(k);
    return Array.isArray(answer)?answer.join("; "):answer;
  })]));
 }
 return parts.join("");
}