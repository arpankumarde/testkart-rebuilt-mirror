import React from "react";
import { useQuery } from "@tanstack/react-query";
import { getBadges } from "../endpoints/teachers/badges_POST.schema";
import { levels } from "../helpers/educatorBadgeConfig";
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

type Educator={liveTestId?:number;id?:number|null;slug?:string|null;level?:string|null};
function useBadge({liveTestId,id,slug,level}:Educator){
 const key=liveTestId?"l:"+liveTestId:id?"i:"+id:slug?"s:"+slug:"";
 const {data}=useQuery({queryKey:["educatorBadge",key],queryFn:()=>lookup(key),enabled:!!key&&level===undefined,staleTime:300000,retry:1});
 return levels.find(b=>b.name===(level===undefined?data:level));
}

type LevelName=(typeof levels)[number]["name"];

/* The milestone shields redrawn with one bold shape each, so they stay sharp at small sizes. */
const glyphs:Record<LevelName,React.ReactNode>={
 Rising:<path d="M12 5.300c.6 3 4.600 4.700 4.600 8.600a4.600 4.600 0 0 1-9.200 0c0-1.700.9-2.900 1.800-3.800.2 1 .7 1.600 1.300 1.900C10.300 9.500 10.800 7 12 5.300Z"/>,
 Popular:<><circle cx="12" cy="8.700" r="2.800"/><path d="M6.800 16.800c0-3 2.300-4.600 5.200-4.600s5.200 1.600 5.200 4.600Z"/></>,
 Star:<path d="m12 5.400 1.900 3.900 4.300.6-3.100 3 .7 4.300-3.800-2-3.800 2 .7-4.300-3.100-3 4.300-.6Z"/>,
 Elite:<path fillRule="evenodd" d="M12 4.800a4.300 4.300 0 1 1 0 8.600A4.300 4.300 0 0 1 12 4.800Zm0 2.600a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400ZM9 13.900l-.9 4.700 3.900-2.100 3.900 2.100-.9-4.700c-1.900.9-4.100.9-6 0Z"/>,
};

function Emblem({name}:{name:LevelName}){
 return <svg className={styles.emblem} viewBox="1 0 22 24" aria-hidden="true">
  <path className={styles.shield} d="M12 1.200 20.800 4v8c0 5-3.500 8.800-8.800 10.800C6.700 20.800 3.200 17 3.200 12V4Z"/>
  <g className={styles.glyph}>{glyphs[name]}</g>
 </svg>;
}

/** The educator's level as text under their name. Pass onAvatar when TeacherBadgeAvatar already shows the emblem. */
export function TeacherBadge({profile,onAvatar,...educator}:Educator&{profile?:boolean;onAvatar?:boolean}){
 const badge=useBadge(educator);
 if(!badge)return null;
 return <span className={profile?styles.profile:styles.byline} data-level={badge.name}>
  {!onAvatar&&<Emblem name={badge.name}/>}
  <span>{badge.name} Educator</span>
 </span>;
}

/** Wraps an educator's photo and pins their level emblem to its corner. */
export function TeacherBadgeAvatar({large,children,...educator}:Educator&{large?:boolean;children:React.ReactNode}){
 const badge=useBadge(educator);
 return <span className={`${styles.avatar} ${large?styles.large:""}`} data-level={badge?.name}>
  {children}
  {badge&&<Emblem name={badge.name}/>}
 </span>;
}