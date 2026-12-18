import React,{useState} from "react";
import {Star} from "lucide-react";
import {Button} from "./Button";
import {getExpertReviews,type OutputType} from "../endpoints/experts/reviews_GET.schema";
import styles from "./ExpertStudentReviews.module.css";

export function ExpertStudentReviews({teacherId,initial}:{teacherId:number;initial:OutputType}){
 const [extra,setExtra]=useState<OutputType["items"]>([]);
 const [offset,setOffset]=useState(initial.items.length);
 const [total,setTotal]=useState(initial.total);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState(false);
 const items=[...new Map([...initial.items,...extra].map(r=>[r.id,r])).values()];
 async function more(){
   if(loading)return;
   setLoading(true);setError(false);
   try{
     const page=await getExpertReviews({teacherId,offset});
     setExtra(prev=>[...prev,...page.items]);
     setTotal(page.items.length?page.total:items.length);
     setOffset(offset+page.items.length);
   }catch{setError(true)}finally{setLoading(false)}
 }
 return <>
   <p className={styles.caption}>Showing 4- and 5-star ratings from students. Written reviews appear first.</p>
   <div className={styles.grid}>
     {items.map(r=><article key={r.id} className={styles.card}>
       <header className={styles.header}>
         <span className={styles.avatar} aria-hidden="true">{Array.from(r.author)[0]?.toUpperCase()}</span>
         <div className={styles.person}><strong>{r.author}</strong>
          {r.posted&&<time dateTime={r.posted}>{new Date(r.posted).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})}</time>}
         </div>
         <span className={styles.score} aria-label={r.rating+" out of 5 stars"}><Star size={15} fill="currentColor" aria-hidden="true"/>{r.rating}/5</span>
       </header>
       {r.body&&<p className={styles.body}>{r.body}</p>}
       <footer className={styles.product}><span>{r.kind}</span>{r.title}</footer>
     </article>)}
   </div>
   <div className={styles.controls}>
     <span role="status">{items.length} of {total} ratings</span>
     {error&&<span role="alert">Reviews couldn’t load.</span>}
     {offset<total&&<Button variant="outline" disabled={loading} onClick={more}>{loading?"Loading…":error?"Try again":"Show more reviews"}</Button>}
   </div>
 </>;
}