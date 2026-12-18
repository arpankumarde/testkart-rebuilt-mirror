import React from "react";
import type {Field,Answers} from "../helpers/teachForms";
import s from "./TeachQuestions.module.css";
export function TeachQuestions({fields,answers,onChange}:{fields:Field[];answers:Answers;onChange:(a:Answers)=>void}){
 return <>{fields.map((f,i)=>{
 const key="answer-"+f.id, value=answers[f.id], current=typeof value==="string"?value:"", selected=Array.isArray(value)?value:[];
 const update=(v:string|string[])=>onChange({...answers,[f.id]:v});
 const text=<>{i+1}. {f.label||"Untitled question"} {f.required&&<span aria-label="required">*</span>}</>;
 const props={id:key,required:f.required,value:current,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>)=>update(e.target.value)};
 return f.kind==="radio"||f.kind==="multi"?<fieldset key={key} className={s.question}>
 <legend>{text}</legend>{f.options.map((v,j)=><label className={s.choice} key={j}>
 <input type={f.kind==="radio"?"radio":"checkbox"} name={key} checked={f.kind==="radio"?current===v:selected.includes(v)} required={f.required&&f.kind==="radio"} onChange={e=>update(f.kind==="radio"?v:e.target.checked?[...selected,v]:selected.filter(x=>x!==v))}/>{v}</label>)}
 </fieldset>:<div key={key} className={s.question}>
 <label htmlFor={key}>{text}</label>
 {f.kind==="select"?<select {...props}><option value="">Choose an option</option>{f.options.map((v,j)=><option key={j}>{v}</option>)}</select>:
 f.kind==="long"?<textarea {...props} maxLength={3000} rows={4}/>:<input {...props} type={f.kind==="short"?"text":f.kind==="phone"?"tel":f.kind} maxLength={300} step={f.kind==="number"?"any":undefined}/>}
 </div>
 })}</>
}