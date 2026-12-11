import React,{useState} from "react";
import { Helmet } from "react-helmet";
import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { ArrowUp,ArrowDown,Plus,Trash2,Save,ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { Button } from "../components/Button";
import { getAdminExamSpotlights } from "../endpoints/admin/exam-spotlights/config_GET.schema";
import { saveAdminExamSpotlights } from "../endpoints/admin/exam-spotlights/config_POST.schema";
import { MAX_EXAM_SPOTLIGHTS,spotlightQueryKey,type SpotlightConfig,type SpotlightExam } from "../helpers/homepageExamSpotlight";
import styles from "./admin.exam-spotlights.module.css";

export default function AdminExamSpotlights(){
 const qc=useQueryClient();
 const query=useQuery({queryKey:["admin","exam-spotlights"],queryFn:getAdminExamSpotlights});
 const [draft,setDraft]=useState<SpotlightConfig[]|null>(null);
 const [search,setSearch]=useState("");
 const rows=draft??query.data?.selected??[];
 const matching=(query.data?.exams??[]).filter(e=>!rows.some(r=>r.examId===e.examId)&& (e.examName+" "+e.examSlug).toLowerCase().includes(search.trim().toLowerCase())).slice(0,12);
 const update=(id:number,changes:Partial<SpotlightConfig>)=>setDraft(rows.map(r=>r.examId===id?{...r,...changes}:r));
 const add=(exam:SpotlightExam)=>{if(rows.length>=MAX_EXAM_SPOTLIGHTS)return;setDraft([...rows,{...exam,enabled:true,startsOn:null,endsOn:null}]);setSearch("");};
 const move=(index:number,offset:number)=>{const next=[...rows];const target=index+offset;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];setDraft(next);};
 const mutation=useMutation({
  mutationFn:()=>saveAdminExamSpotlights({exams:rows.map(({examId,enabled,startsOn,endsOn})=>({examId,enabled,startsOn,endsOn}))}),
  onSuccess:async()=>{await qc.invalidateQueries({queryKey:["admin","exam-spotlights"]});await qc.invalidateQueries({queryKey:spotlightQueryKey});setDraft(null);toast.success("Homepage spotlights saved.");},
  onError:(error:Error)=>toast.error(error.message)
 });
 const invalid=rows.some(r=>r.startsOn&&r.endsOn&&r.startsOn>r.endsOn);
 return <main className={styles.page}>
  <Helmet><title>Exam spotlights | Testkart Admin</title></Helmet>
  <ConsolePageHeader title="Homepage exam spotlights" description="Choose the exams that appear in individual spotlight sections on the homepage. Content is ranked automatically using the existing popularity signals.">
    <Button variant="outline" asChild><Link to="/" target="_blank" rel="noreferrer">View homepage <ExternalLink size={16}/></Link></Button>
    <Button disabled={!draft||mutation.isPending||invalid||query.isLoading} onClick={()=>mutation.mutate()}><Save size={16}/>{mutation.isPending?"Saving…":"Save changes"}</Button>
  </ConsolePageHeader>
  {query.isError?<section className={styles.panel}><p role="alert">Could not load spotlight configuration.</p><Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></section>:query.isLoading?<p>Loading exam spotlights…</p>:<>
   <section className={styles.panel}>
    <div className={styles.heading}><div><h2>Selected exams</h2><p>Homepage order, top to bottom. Optional dates use India time and are inclusive.</p></div><span>{rows.length} / {MAX_EXAM_SPOTLIGHTS}</span></div>
    {rows.length===0?<p className={styles.empty}>No exams selected. Add an exam below.</p>:<div className={styles.list}>
      {rows.map((r,i)=><article key={r.examId} className={styles.item}>
        <div className={styles.exam}><strong>{r.examName}</strong><span>{r.examSlug}</span></div>
        <label className={styles.toggle}><input type="checkbox" checked={r.enabled} disabled={mutation.isPending} onChange={e=>update(r.examId,{enabled:e.target.checked})}/>{r.enabled?"Enabled":"Hidden"}</label>
        <label className={styles.date}>Start date<input type="date" value={r.startsOn??""} disabled={mutation.isPending} onChange={e=>update(r.examId,{startsOn:e.target.value||null})}/></label>
        <label className={styles.date}>End date<input type="date" value={r.endsOn??""} min={r.startsOn??undefined} disabled={mutation.isPending} onChange={e=>update(r.examId,{endsOn:e.target.value||null})}/></label>
        <div className={styles.actions}><Button variant="outline" size="icon-sm" aria-label={`Move ${r.examName} up`} disabled={i===0||mutation.isPending} onClick={()=>move(i,-1)}><ArrowUp size={16}/></Button><Button variant="outline" size="icon-sm" aria-label={`Move ${r.examName} down`} disabled={i===rows.length-1||mutation.isPending} onClick={()=>move(i,1)}><ArrowDown size={16}/></Button><Button variant="ghost" size="icon-sm" aria-label={`Remove ${r.examName}`} disabled={mutation.isPending} onClick={()=>setDraft(rows.filter(x=>x.examId!==r.examId))}><Trash2 size={16}/></Button></div>
        {r.startsOn&&r.endsOn&&r.startsOn>r.endsOn&&<p className={styles.error}>End date must be on or after start date.</p>}
      </article>)}
    </div>}
    <p className={styles.note}>Only enabled exams within their selected date window appear. Exams without eligible published resources are automatically hidden. The cached homepage may take up to 15 minutes to reflect changes.</p>
   </section>
   <section className={styles.panel}>
    <h2>Add exams</h2><p>Search the existing exam catalogue. Each selected exam gets its own spotlight.</p>
    <input className={styles.search} type="search" placeholder="Search exam name, e.g. NEET, JEE, CBSE" aria-label="Search exams" value={search} onChange={e=>setSearch(e.target.value)}/>
    {rows.length>=MAX_EXAM_SPOTLIGHTS?<p className={styles.empty}>You have reached the limit of {MAX_EXAM_SPOTLIGHTS} spotlight sections.</p>:!search.trim()?<p className={styles.empty}>Enter an exam name to search.</p>:matching.length?<div className={styles.results}>{matching.map(e=><div key={e.examId} className={styles.result}><div className={styles.exam}><strong>{e.examName}</strong><span>{e.examSlug}</span></div><Button variant="outline" size="sm" disabled={mutation.isPending} onClick={()=>add(e)}><Plus size={16}/> Add</Button></div>)}</div>:<p className={styles.empty}>No matching exams.</p>}
   </section>
   {draft&&<div className={styles.footer}><span>Unsaved changes</span><Button variant="outline" disabled={mutation.isPending} onClick={()=>setDraft(null)}>Discard changes</Button><Button disabled={invalid||mutation.isPending} onClick={()=>mutation.mutate()}>Save changes</Button></div>}
   </>}
 </main>;
}