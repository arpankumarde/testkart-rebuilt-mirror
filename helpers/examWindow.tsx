import React,{useEffect,useRef,useState} from "react";
import {Button} from "../components/Button";

export function examPopup(item:number){
 const features=["popup=yes","toolbar=no","location=no","directories=no","status=no","menubar=no","scrollbars=yes","resizable=yes","left=0","top=0","width="+window.screen.availWidth,"height="+window.screen.availHeight];
 const child=window.open("about:blank","_blank",features.join(","));
 if(child){child.name="tk-exam-"+item;child.opener=null;}
 return child;
}
export function isExamWindow(item:number|undefined){
 return typeof window!=="undefined" && !!item && window.name==="tk-exam-"+item;
}
export async function enterExamScreen(){
 try{
  if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
  return true;
 }catch{return false}
}
export async function closeExamWindow(){
 try{if(document.fullscreenElement) await document.exitFullscreen()}catch{}
 window.close();
}
export function CloseExam({item}:{item?:number}){
 const [show,setShow]=useState(false);
 useEffect(()=>setShow(isExamWindow(item)),[item]);
 return show?<div style={{display:"flex",justifyContent:"center",padding:12}}><Button variant="outline" onClick={()=>void closeExamWindow()}>Close exam window</Button></div>:null;
}
export function usePracticeWindow(item:number,refresh:()=>void){
 const child=useRef<Window|null>(null);
 const [waiting,setWaiting]=useState(false);
 const [blocked,setBlocked]=useState(false);
 const [mode,setMode]=useState("");
 const fresh=useRef(refresh);
 fresh.current=refresh;
 useEffect(()=>{
  if(isExamWindow(item)){
   try{
    const key="practice-action-"+item;
    const action=sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if(action)setMode(action);
   }catch{}
  }
 },[item]);
 useEffect(()=>{
  if(!waiting)return;
  const timer=setInterval(()=>{
   if(child.current?.closed){child.current=null;setWaiting(false);fresh.current()}
  },700);
  return ()=>clearInterval(timer);
 },[waiting]);
 function launch(action:string,run:()=>void){
  if(isExamWindow(item)){void enterExamScreen();run();return}
  if(child.current&&!child.current.closed){child.current.focus();return}
  let win:Window|null=null;
  try{
   win=examPopup(item);
   if(!win)throw Error();
   win.sessionStorage.setItem("practice-action-"+item,action);
   win.location.replace(window.location.href);
   child.current=win;
   setWaiting(true);
   setBlocked(false);
  }catch{win?.close();setBlocked(true)}
 }
 return {launch,mode,clear:()=>setMode(""),waiting,blocked,focus:()=>child.current?.focus()};
}