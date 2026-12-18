import React from "react";
import { useQuery } from "@tanstack/react-query";
import { getBadges } from "../endpoints/teachers/badges_POST.schema";
import { levels } from "../helpers/educatorBadgeConfig";
import { icons } from "../helpers/educatorBadgeIcons";
import styles from "./TeacherBadge.module.css";

type Entry={key:string;resolve:(level:string|null)=>void;reject:(e:unknown)=>void};
let queue:Entry[]=[];
function lookup(key:string){
 return new Promise<string|null>((resolve,reject)=>{
  queue.push({key,resolve,reject});
  if(queue.length!==1)return;
  setTimeout(()=>{
   const pending=queue;
   queue=[];
   while(pending.length){
    const batch=pending.splice(0,80);
    getBadges(batch.map(b=>b.key)).then(result=>{
     batch.forEach(b=>b.resolve(result[b.key]??null));
    }).catch(e=>batch.forEach(b=>b.reject(e)));
   }
  },10);
 });
}
type Props={liveTestId?:number;id?:number|null;slug?:string|null;level?:string|null;profile?:boolean};
export function TeacherBadge({liveTestId,id,slug,level,profile}:Props){
 const key=liveTestId?"l:"+liveTestId:id?"i:"+id:slug?"s:"+slug:"";
 const {data}=useQuery({queryKey:["educatorBadge",key],queryFn:()=>lookup(key),enabled:!!key&&level===undefined,staleTime:300000,retry:1});
 const badge=levels.find(b=>b.name===(level===undefined?data:level));
 if(!badge)return null;
 const size=profile?17:14;
 return <span className={profile?styles.profile:styles.byline}>
  <img width={size} height={size} alt="" src={icons[badge.name]} />
  <span>{badge.name} Educator</span>
 </span>;
}