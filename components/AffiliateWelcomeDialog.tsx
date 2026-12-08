import React,{useEffect,useRef,useState} from "react";
import { useLocation,useNavigate } from "react-router-dom";
import { Gift } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { AFFILIATE_RATE_PERCENT } from "../helpers/affiliateRate";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogFooter } from "./Dialog";
import { Button } from "./Button";
import styles from "./AffiliateWelcomeDialog.module.css";
export function AffiliateWelcomeDialog({role="student"}:{role?:"student"|"teacher"}){
 const {authState}=useAuth();
 const navigate=useNavigate();
 const location=useLocation();
 const id=authState.type==="authenticated"&&authState.user.role===role&&!authState.impersonatorAdminId&&(role==="student"||authState.user.teacherRole==="owner")?authState.user.id:null;
 const affiliatePath=role==="teacher"?"/teacher/affiliate":"/student/affiliate";
 const contactReady=authState.type==="authenticated"&&!!authState.user.email&&!!authState.user.mobileNumber&&!authState.user.examFocusPromptDue;
 const seen=useRef(new Set<number>());
 const [open,setOpen]=useState(false);
 const [contactDismissed,setContactDismissed]=useState(false);
 useEffect(()=>{
   setContactDismissed(false);
   if(id===null)return;
   const check=()=>{try{const at=Number(localStorage.getItem("testkart_contact_info_dismissed_"+id)||0);setContactDismissed(at>0&&Date.now()-at<7*86400000)}catch{}};
   check();window.addEventListener("testkart-contact-dismissed",check);
   return()=>window.removeEventListener("testkart-contact-dismissed",check);
 },[id]);
 const markSeen=()=>{if(id===null)return;seen.current.add(id);try{localStorage.setItem("testkart-affiliate-intro-v1:"+id,"1")}catch{}};
 useEffect(()=>{
   if(id===null||(!contactReady&&!contactDismissed)||seen.current.has(id))return;
   try{if(localStorage.getItem("testkart-affiliate-intro-v1:"+id))return}catch{}
   if(location.pathname===affiliatePath){seen.current.add(id);try{localStorage.setItem("testkart-affiliate-intro-v1:"+id,"1")}catch{};return}
   const timer=setTimeout(()=>setOpen(true),700);
   return()=>clearTimeout(timer);
 },[id,contactReady,contactDismissed,location.pathname,affiliatePath]);
 if(id===null)return null;
 const close=()=>{markSeen();setOpen(false)};
 return <Dialog open={open} onOpenChange={value=>{if(!value)close()}}>
  <DialogContent className={styles.content}><DialogHeader>
   <div className={styles.icon}><Gift size={28}/></div>
   <DialogTitle>Introducing Testkart Affiliate</DialogTitle>
   <DialogDescription>Discover how optional educational product referrals work. No purchase or sign-up fee is required.</DialogDescription>
  </DialogHeader><div className={styles.body}><p>{role==="teacher"?"Choose another teacher’s paid educational product":"Choose a paid study product"}, copy your unique link and share it with someone who wants it. Qualifying purchases can earn a reward of {AFFILIATE_RATE_PERCENT}% of Testkart's platform share.</p><p>{role==="teacher"?"Credited earnings are itemised in the teacher wallet and eligible adult teachers may withdraw them after bank verification.":"Rewards are educational credits only."} Approved rewards credit after 7 days if no refund request is recorded (7 days after completion for live courses). Participation is optional; disclose the referral and respect recipients' privacy.</p></div>
  <DialogFooter><Button variant="outline" onClick={close}>Not now</Button><Button onClick={()=>{close();navigate(affiliatePath)}}>Learn more</Button></DialogFooter>
  </DialogContent>
 </Dialog>;
}