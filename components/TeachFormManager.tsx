import { ImageUploader } from "./ImageUploader";
import { STORE_FILE_FOLDER, STORE_POST_IMAGE_MAX_MB } from "../helpers/storePosts";
import {ChevronDown,Download,ArrowUp,ArrowDown,Trash2,Megaphone} from "lucide-react";
import React,{useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Button} from "./Button";
import {TeachQuestions} from "./TeachQuestions";
import {blankField,choices,formApi,kinds,rupees,type FormDefinition,type Field,type Answers,type Kind,type Submission,type Summary} from "../helpers/teachForms";
import {schema} from "../endpoints/teacher/store/forms_POST.schema";
import s from "./TeachFormManager.module.css";

const api="teacher/store/forms";
const fresh=():FormDefinition=>({title:"",description:"",id:"",version:0,amount:0,published:false,fields:[blankField("Full name"),blankField("Mobile number","phone")]});
function ExportButton({form}:{form:Summary}){
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 async function download(){
  setBusy(true);setFailed(false);
  try{
   const res=await fetch("/_api/teacher/store/forms-export",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({id:form.id})});
   if(!res.ok||!res.headers.get("content-type")?.startsWith("text/csv"))throw Error();
   const url=URL.createObjectURL(await res.blob());
   const a=document.createElement("a");a.href=url;
   a.download=(form.title.replace(/[^\p{L}\p{N}\p{M} _-]/gu,"").trim().slice(0,90)||"Form")+" - responses.csv";
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{setFailed(true)}finally{setBusy(false)}
 }
 return <div><Button disabled={busy} size="sm" onClick={download}><Download size={16}/>{busy?"Exporting…":"Export CSV"}</Button>{failed&&<p role="alert">Export failed. Please retry.</p>}</div>
}
function Inbox({form}:{form:Summary}){
 const [page,set]=useState(1);
 const {data,isError}=useQuery({queryKey:["teach-inbox",form.id,page],queryFn:()=>formApi<{rows:Submission[];more:boolean}>(api,{action:"responses",id:form.id,page}),gcTime:0});
 if(isError)return <p role="alert">Responses could not be loaded.</p>;
 if(!data)return <p>Loading responses…</p>;
 return <div className={s.stack}><div className={s.row}><h3>{form.title}</h3>{!!data.rows.length&&<ExportButton form={form}/>}</div>
 {!data.rows.length&&<p>No responses yet.</p>}
 {data.rows.map(r=><details key={r.id} className={s.box}><summary>
 <b>{String(r.answers[r.fields[0].id]||"Response").slice(0,65)}</b> · {r.status} {r.amount?rupees(r.amount):""}
 <small>{new Date(r.created).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST {r.order?" · Order #"+r.order:""}</small>
 </summary>{r.fields.map(q=><p key={q.id}><small>{q.label}</small>{[r.answers[q.id]].flat().join(", ")||"—"}</p>)}</details>)}
 {(page>1||data.more)&&<div className={s.row}><Button variant="outline" disabled={page===1} onClick={()=>set(page-1)}>Previous</Button><Button variant="outline" disabled={!data.more} onClick={()=>set(page+1)}>Next</Button></div>}
 </div>
}
export function TeachFormManager({handle,host}:{handle:string;host:string}){
 const link=(id:string)=>"https://"+host+"/forms/"+id;
 const client=useQueryClient(),key=["teach-forms",handle];
 const list=useQuery({queryKey:key,queryFn:()=>formApi<{forms:Summary[];rate:number}>(api,{action:"list"}),gcTime:0});
 const [editing,setEditing]=useState("");
 const [uploading,setUploading]=useState(false);
 const [paid,setPaid]=useState(false);
 const [draft,set]=useState<FormDefinition|null>(null), [inbox,view]=useState<Summary|null>(null);
 const [preview,show]=useState(false),[answers,answer]=useState<Answers>({}),[busy,wait]=useState(false),[message,say]=useState("");
 function open(form:FormDefinition|null){setEditing("");setPaid(!!form?.amount);set(form);view(null);say("");show(false);answer({})}
 async function promote(form:Summary){
  if(busy)return;
  wait(true);say("");
  try{await formApi(api,{action:"promote",id:form.id,promote:!form.promote});await client.invalidateQueries({queryKey:key});say(form.promote?"Promotion stopped.":"This form now pops up on your website’s home page.")}
  catch(e){say((e as Error).message)}finally{wait(false)}
 }
 async function save(form:FormDefinition,published:boolean){
  if(busy||uploading)return;
  if(draft&&paid&&!(form.amount>=1)){say("Enter a fee of at least ₹1.");return}
  const cleaned=form.fields.map(f=>({...f,options:f.options.filter(v=>v.trim())}));
  const input=schema.safeParse({...form,fields:cleaned,id:form.id||undefined,published,action:"save"});
  if(!input.success){
   const invalid=cleaned.find(f=>!f.label.trim()||choices(f.kind)&&(f.options.length<2||new Set(f.options.map(v=>v.trim())).size!==f.options.length));
   if(invalid){show(false);setEditing(invalid.id)}
   say(input.error.issues[0].message);return
  }
  wait(true);say("");
  try{await formApi(api,input.data);await client.invalidateQueries({queryKey:key});open(null);say(published?"Form published. Copy the link to share it.":"Saved. This form is closed to submissions.")}
  catch(e){say((e as Error).message)}finally{wait(false)}
 }
 if(inbox)return <div className={s.stack}><div><Button variant="outline" onClick={()=>open(null)}>Back to forms</Button></div><Inbox form={inbox}/></div>;
 if(!draft)return <div className={s.stack}>
 <div className={s.row}><span>{list.data ? list.data.forms.length===1?"1 form":list.data.forms.length+" forms" : "Your forms"}</span><Button onClick={()=>open(fresh())}>+ Create form</Button></div>
 {message&&<p role="status">{message}</p>}
 {list.isError?<p>Unable to load forms. <button onClick={()=>list.refetch()}>Retry</button></p>:!list.data?<p>Loading forms…</p>:!list.data.forms.length?<div className={s.box}>Start with a name and phone number, then add your own questions.</div>:
 list.data.forms.map(f=><article className={s.box} key={f.id}>
 <small>{f.published?"Open":"Closed"} · {rupees(f.amount)} · {f.responses} confirmed · {f.pending} pending{f.promote&&<span className={s.promoted}>Promoted</span>}</small>
 <div className={s.formHeading}>{f.coverUrl&&<img src={f.coverUrl} loading="lazy" alt=""/>}<h3>{f.title}</h3></div>
 <div className={s.row}>
 <Button size="sm" onClick={()=>view(f)}>Responses</Button>
 <Button variant="outline" size="sm" onClick={()=>open(f)}>Edit</Button>
 {f.published&&<Button size="sm" variant="outline" onClick={async()=>{try{await navigator.clipboard.writeText(link(f.id));say("Link copied")}catch{say(link(f.id))}}}>Copy link</Button>}
 {f.published&&<Button size="sm" variant="outline" disabled={busy} aria-pressed={!!f.promote} onClick={()=>promote(f)}><Megaphone size={16}/>{f.promote?"Stop promoting":"Promote"}</Button>}
 <Button size="sm" variant="outline" disabled={busy} onClick={()=>save(f,!f.published)}>{f.published?"Close form":"Publish"}</Button>
 </div></article>)}
 </div>;
 const fields=draft.fields;
 const patch=(p:Partial<FormDefinition>)=>{set({...draft,...p});say("")};
 const edit=(i:number,p:Partial<Field>)=>patch({fields:fields.map((f,j)=>i===j?{...f,...p}:f)});
 function move(i:number,d:number){const copy=fields.slice();copy.splice(i+d,0,...copy.splice(i,1));patch({fields:copy})}
 return <div className={s.stack}>
 <div className={s.row}><Button variant="outline" size="sm" disabled={uploading||busy} onClick={()=>open(null)}>Cancel</Button><Button size="sm" variant="outline" disabled={uploading||busy} onClick={()=>show(!preview)}>{preview?"Edit questions":"Preview"}</Button></div>
 {preview?<div className={s.box}>{draft.coverUrl&&<img className={s.hero} src={draft.coverUrl} alt=""/>}<small>Preview · {rupees(draft.amount)}</small><h2>{draft.title||"Untitled form"}</h2><p>{draft.description}</p><TeachQuestions fields={fields} answers={answers} onChange={answer}/></div>:<>
 <div className={s.box}>
 <label>Form title<input value={draft.title} placeholder="e.g. NEET revision workshop" maxLength={140} onChange={e=>patch({title:e.target.value})}/></label>
 <div className={s.cover}>
   <small>Thumbnail (optional) · 1280 × 720 recommended</small>
   <ImageUploader folder={STORE_FILE_FOLDER} maxSizeInMB={STORE_POST_IMAGE_MAX_MB}
     label="Add a thumbnail" actions="toolbar" currentImageUrl={draft.coverUrl??undefined}
     onUploadStart={()=>setUploading(true)} onError={()=>setUploading(false)}
     onSuccess={({url,fileId})=>{
       set(current=>current?{...current,coverKey:url?fileId:null,coverUrl:url||null}:current);
       setUploading(false);say("");
     }}/>
 </div>
 <textarea aria-label="Description" placeholder="Description (optional)" rows={2} maxLength={2000} value={draft.description} onChange={e=>patch({description:e.target.value})}/>
 <div className={s.row}><div className={s.toggle} role="group" aria-label="Form fee">
 <button aria-pressed={!paid} onClick={()=>{setPaid(false);patch({amount:0})}}>Free</button>
 <button aria-pressed={paid} onClick={()=>{if(!paid){setPaid(true);patch({amount:499})}}}>Paid</button></div>
 {paid&&<label>Fee in ₹<input type="number" min="1" step="0.01" max="99999" value={Number.isFinite(draft.amount)?draft.amount:""} onChange={e=>patch({amount:e.target.value?Number(e.target.value):NaN})}/></label>}</div>
 {paid&&<small>Students sign in and pay via PayU. {list.data&&<>Your current website fee is {list.data.rate}%. </>}Only confirmed payments count as registrations.</small>}
 </div>
 <div className={s.questions}>
 {fields.map((q,i)=>(
 <section key={q.id} className={s.question}>
 <button className={s.summary} aria-expanded={editing===q.id} onClick={()=>setEditing(editing===q.id?"":q.id)}>
 <span>{i+1}</span><span>{q.label||"New question"}{q.required?" *":""}<small>{kinds[q.kind]}</small></span><ChevronDown size={17}/>
 </button>
 {editing===q.id&&<div className={s.editor}>
 <input aria-label={"Question "+(i+1)} placeholder="Enter question" value={q.label} maxLength={180} onChange={e=>edit(i,{label:e.target.value})}/>
 <div className={s.row}>
 <select aria-label={"Type of question "+(i+1)} value={q.kind} onChange={e=>{const kind=e.target.value as Kind;edit(i,{kind,options:choices(kind)?q.options.length?q.options:["",""]:[]})}}>
 {Object.entries(kinds).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select>
 <label className={s.check}><input type="checkbox" checked={q.required} onChange={e=>edit(i,{required:e.target.checked})}/>Required</label>
 </div>
 {choices(q.kind)&&<label>Options, one per line<textarea rows={4} value={q.options.join("\n")} onChange={e=>edit(i,{options:e.target.value.split("\n")})}/></label>}
 <div className={s.tools}>
 <button aria-label="Move question up" title="Move up" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={17}/></button>
 <button aria-label="Move question down" title="Move down" disabled={i===fields.length-1} onClick={()=>move(i,1)}><ArrowDown size={17}/></button>
 <button disabled={fields.length===1} onClick={()=>patch({fields:fields.filter(f=>f.id!==q.id)})}><Trash2 size={15}/>Remove</button>
 </div></div>}
 </section>))}
 <button className={s.add} disabled={fields.length>=50} onClick={()=>{const q=blankField();patch({fields:[...fields,q]});setEditing(q.id)}}>+ Add question</button>
 </div>
 <small>Never ask for passwords, OTPs or banking details.</small>
 </>}
 {message&&<p role="alert">{message}</p>}
 <div className={s.row}><Button variant="outline" disabled={busy||uploading} onClick={()=>save(draft,false)}>{draft.published?"Save and close form":"Save draft"}</Button><Button disabled={busy||uploading} onClick={()=>save(draft,true)}>{draft.published?"Save changes":"Publish form"}</Button></div>
 </div>
}