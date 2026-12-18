import React from "react";
import { useQuery } from "@tanstack/react-query";
import { getBadgeProgress } from "../endpoints/teacher/badge-progress_GET.schema";
import { levels,badgeProgress } from "../helpers/educatorBadgeConfig";
import { icons } from "../helpers/educatorBadgeIcons";
import styles from "./EducatorMilestones.module.css";

const fmt=(n:number)=>n.toLocaleString("en-IN");
export function EducatorMilestones({owner}:{owner:number}){
 const {data,isError,refetch}=useQuery({queryKey:["teacher-badge-progress",owner],queryFn:getBadgeProgress,retry:1});
 if(!data)return isError?<p>Couldn’t load your badges. <button type="button" onClick={()=>refetch()}>Try again</button></p>:<p role="status">Loading badges…</p>;
 const {count,peak}=data;
 const {current,next}=badgeProgress(count,peak);
 const remaining=next?next.min-count:0;
 return <div className={styles.wrap}>
  <ol className={styles.levels} aria-label="Badge milestones">
   {levels.map(b=>{
    const status=b===current?"Current":b===next?"Next":current&&b.min<current.min?"Completed":"Locked";
    return <li key={b.name} data-state={status} aria-current={b===current?"step":undefined} style={{"--tone":b.color} as React.CSSProperties}>
     <img src={icons[b.name]} alt="" width={36} height={36}/>
     <strong>{b.name} Educator</strong>
     <span>{fmt(b.min)} students</span>
     <b>{status}</b>
    </li>
   })}
  </ol>
  {next?<div>
   <div className={styles.summary}>
    <span>{fmt(remaining)} more paid {remaining===1?"student":"students"} to reach {next.name} Educator</span>
    <strong>{fmt(count)} / {fmt(next.min)}</strong>
   </div>
   <div className={styles.track} role="progressbar" aria-label={"Progress to "+next.name+" Educator"} aria-valuenow={count} aria-valuemin={0} aria-valuemax={next.min}>
    <div style={{width:(count/next.min*100)+"%",background:next.color}}/>
   </div>
  </div>:<strong>You've reached the highest badge</strong>}
  <p>Each student counts once when they pay you ₹49 or more in one order after discounts. Sponsored and refunded orders don’t count. You keep every badge you earn.</p>
 </div>;
}