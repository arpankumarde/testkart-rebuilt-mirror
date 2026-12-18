import {useEffect,useRef,useState} from 'react';
import {enterExamScreen} from './examWindow';

export function useExamFocus(attempt?:number|null,dedicated=false){
 const root=useRef<HTMLDivElement>(null);
 const [count,setCount]=useState(0);
 const [warning,setWarning]=useState(false);
 const [outside,setOutside]=useState(false);
 const [denied,setDenied]=useState(false);
 useEffect(()=>{
  const node=root.current;
  if(!node||!attempt)return;
  const key='tk-focus-count-'+attempt;
  let total=0;
  try{total=Number(sessionStorage.getItem(key))||0}catch{}
  setCount(total);
  let away=false,full=!!document.fullscreenElement;
  let last=-Infinity;
  const record=()=>{
   const now=performance.now();
   if(now-last<450)return;
   last=now;
   total++;
   setCount(total);
   setWarning(true);
   try{sessionStorage.setItem(key,String(total))}catch{}
  };
  const blur=()=>{if(!away){away=true;record()}};
  const focus=()=>{if(!document.hidden)away=false};
  const visibility=()=>{if(document.hidden)blur();else if(document.hasFocus())focus()};
  const fullscreen=()=>{
   const next=!!document.fullscreenElement;
   if(full&&!next&&!away)record();
   full=next;
   if(next){setOutside(false);setDenied(false)}
  };
  const prevent=(e:Event)=>e.preventDefault();
  const keys=(e:KeyboardEvent)=>{
   if(e.key==='F12'||e.key==='PrintScreen'||((e.ctrlKey||e.metaKey)&&['c','v','x','u','p','s'].includes(e.key.toLowerCase())))e.preventDefault();
  };
  const events=['copy','cut','paste','selectstart','contextmenu'];
  events.forEach(name=>node.addEventListener(name,prevent,true));
  const keydown=(e:KeyboardEvent)=>{
   if(e.target===document.body||e.target===document.documentElement||node.contains(e.target as Node))keys(e);
  };
  document.addEventListener('keydown',keydown,true);
  window.addEventListener('blur',blur);
  window.addEventListener('focus',focus);
  document.addEventListener('visibilitychange',visibility);
  document.addEventListener('fullscreenchange',fullscreen);
  const timer=setTimeout(()=>{if(dedicated&&!full)setOutside(true)},500);
  return ()=>{
   clearTimeout(timer);
   events.forEach(name=>node.removeEventListener(name,prevent,true));
   document.removeEventListener('keydown',keydown,true);
   window.removeEventListener('blur',blur);
   window.removeEventListener('focus',focus);
   document.removeEventListener('visibilitychange',visibility);
   document.removeEventListener('fullscreenchange',fullscreen);
  };
 },[attempt,dedicated]);
 const dismiss=()=>{setWarning(false);setOutside(false);setDenied(false)};
 const restore=async()=>{if(await enterExamScreen())dismiss();else setDenied(true)};
 return {root,count,warning,outside,denied,dismiss,restore};
}