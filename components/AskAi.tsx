import React, { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, BookOpen, FileText, GraduationCap, Layers, Loader2, Plus, Send, X, Search, LifeBuoy } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../helpers/useAuth";
import { postAskAi, AskAiRequestError, type OutputType, type AskAiProduct } from "../endpoints/ask-ai/chat_POST.schema";
import { getAskAiQuota } from "../endpoints/ask-ai/quota_GET.schema";
import styles from "./AskAi.module.css";

const LOGO="/_cdn/static/e2b837ae-7aef-4f39-bcfa-66f597aeca99-ask-ai-logo-centred.svg";
const kinds={test:{label:"Test series",Icon:BookOpen},course:{label:"Course",Icon:GraduationCap},product:{label:"Study notes",Icon:FileText},bundle:{label:"Bundle",Icon:Layers}};
type Turn={question:string;response?:OutputType;error?:string};
type Props={onLogin?:()=>void;marketplace?:boolean};

function Mark({animate=false}:{animate?:boolean}){
  return <span className={styles.mark}><img src={LOGO} alt="" className={animate?styles.rotating:undefined}/></span>;
}
function Product({product,onClose}:{product:AskAiProduct;onClose:()=>void}){
  const {label,Icon}=kinds[product.kind];
  return <Link className={styles.product} to={product.href} onClick={onClose}>
    <div className={styles.cover}>{product.thumbnailUrl?<img src={product.thumbnailUrl} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display="none";}}/>:<Icon size={22}/>}</div>
    <div className={styles.productBody}><span className={styles.kind}>{label}</span><strong>{product.title}</strong><span className={styles.teacher}>{product.teacher}</span><span className={styles.price}>{product.priceLabel}</span></div>
    <ArrowUpRight size={16} className={styles.arrow} aria-hidden="true"/>
  </Link>;
}
function Chat({onLogin,marketplace,role}:{onLogin?:()=>void;marketplace?:boolean;role:"student"|"teacher"|null}){
  const [open,setOpen]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const [draft,setDraft]=useState("");
  const [busy,setBusy]=useState(false);
  const [remaining,setRemaining]=useState<number|null>(null);
  const [quotaBusy,setQuotaBusy]=useState(false);
  const [quotaError,setQuotaError]=useState(false);
  const topic=useRef<string|undefined>(undefined);
  const educator=useRef<string|undefined>(undefined);
  const controller=useRef<AbortController|null>(null);
  const quotaController=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  const input=useRef<HTMLTextAreaElement>(null);
  const pending=useRef(false);
  useEffect(()=>()=>controller.current?.abort(),[]);
  function refreshQuota(){
    if(!role||pending.current)return;
    quotaController.current?.abort();
    const abort=new AbortController();quotaController.current=abort;setQuotaBusy(true);setQuotaError(false);
    void getAskAiQuota(abort.signal).then(result=>{if(!abort.signal.aborted)setRemaining(result.remaining);})
      .catch(()=>{if(!abort.signal.aborted)setQuotaError(true);})
      .finally(()=>{if(!abort.signal.aborted){quotaController.current=null;setQuotaBusy(false);}});
  }
  useEffect(()=>{if(open&&role)refreshQuota();return ()=>{quotaController.current?.abort();quotaController.current=null;};},[open,role]);
  useEffect(()=>{if(open&&log.current)log.current.scrollTop=log.current.scrollHeight;},[turns,busy,open]);
  function close(){setOpen(false);}
  function reset(){controller.current?.abort();controller.current=null;pending.current=false;setBusy(false);setTurns([]);setDraft("");topic.current=undefined;educator.current=undefined;input.current?.focus();}
  async function ask(question:string){
    const q=question.trim();
    if(!role||pending.current||q.length<2||q.length>500||remaining===0)return;
    quotaController.current?.abort();quotaController.current=null;setQuotaBusy(false);
    const abort=new AbortController();controller.current=abort;pending.current=true;
    setDraft("");setBusy(true);setTurns(prev=>[...prev,{question:q}]);
    try{
      const result=await postAskAi({question:q,previousTopic:topic.current,previousEducator:educator.current},abort.signal);
      if(abort.signal.aborted)return;
      if(result.topic!==undefined)topic.current=result.topic||undefined;
      if(result.educator!==undefined)educator.current=result.educator||undefined;
      setRemaining(result.remaining);
      setTurns(prev=>prev.map((t,index)=>index===prev.length-1?{...t,response:result}:t));
    }catch(error){
      if(abort.signal.aborted)return;
      if(error instanceof AskAiRequestError&&error.status===429)setRemaining(0);
      setTurns(prev=>prev.map((t,index)=>index===prev.length-1?{...t,error:error instanceof Error?error.message:"Something went wrong. Try again."}:t));
    }finally{if(!abort.signal.aborted){setBusy(false);pending.current=false;controller.current=null;}}
  }
  const starters=["Find APPSC Group 2 mock tests","Show products by Exam Mint","How do teachers create a test series?","Where can students access purchased courses?"];
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild><button type="button" className={`${styles.launcher} ${marketplace?styles.marketplace:""}`} aria-label="Ask AI — Testkart assistant"><Mark animate/><span>Ask AI</span></button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className={styles.overlay}/>
      <Dialog.Content className={styles.panel} onOpenAutoFocus={e=>{e.preventDefault();if(role)input.current?.focus();}} aria-describedby="ask-ai-description">
        <header className={styles.header}>
          <Mark/>
          <div className={styles.heading}><Dialog.Title className={styles.title}>Ask AI</Dialog.Title><Dialog.Description id="ask-ai-description" className={styles.subtitle}>Your Testkart assistant</Dialog.Description></div>
          {role&&<button type="button" className={styles.iconButton} onClick={reset} title="New chat" aria-label="New chat"><Plus size={20}/></button>}
          <Dialog.Close asChild><button type="button" className={styles.iconButton} aria-label="Close Ask AI"><X size={20}/></button></Dialog.Close>
        </header>
        <div className={styles.body} ref={log} role="log" aria-live="polite" aria-label="Conversation">
          {!turns.length&&<div className={styles.welcome}>
            <div className={styles.welcomeIcon}><Mark animate/></div>
            <h2>How can I help?</h2>
            <p>Find study resources or ask about any student or teacher feature. Answers come from Testkart's own resources.</p>
            {role?<div className={styles.starters}>{starters.map((label,index)=><button key={label} type="button" onClick={()=>void ask(label)} disabled={busy||remaining===0}>{index>=2?<LifeBuoy size={17}/>:<Search size={17}/>}<span>{label}</span><ArrowUpRight size={15}/></button>)}</div>:<div className={styles.signIn}>
              <p>Sign in as a student or teacher to start a conversation.</p>
              {onLogin?<button type="button" className={styles.primary} onClick={()=>{close();onLogin();}}>Sign in</button>:<Link to="/" onClick={close} className={styles.primary}>Go to Testkart</Link>}
              <Link to="/help" onClick={close} className={styles.textLink}>Browse Help Centre <ArrowUpRight size={14}/></Link>
            </div>}
          </div>}
          {turns.map((turn,index)=><div key={index} className={styles.turn}>
            <div className={styles.userMessage}>{turn.question}</div>
            {turn.response&&<div className={styles.answer}>
              <div className={styles.answerLabel}><Mark/><span>Ask AI</span></div>
              <p>{turn.response.answer}</p>
              {!!turn.response.products.length&&<div className={styles.products}>{turn.response.products.map(p=><Product key={p.id} product={p} onClose={close}/>)}</div>}
              {!!turn.response.sources.length&&<div className={styles.sources}>
                <span className={styles.sourceLabel}>Testkart sources</span>
                {turn.response.sources.map((s,i)=><div key={s.href+i} className={styles.source}>
                  {s.excerpt&&<p>{s.excerpt}</p>}
                  <Link to={s.href} onClick={close}><BookOpen size={14}/><span>{s.title}</span><ArrowUpRight size={14}/></Link>
                </div>)}
              </div>}
              {turn.response.moreHref&&<Link to={turn.response.moreHref} onClick={close} className={styles.textLink}>{turn.response.moreLabel??"View catalogue results"} <ArrowUpRight size={14}/></Link>}
            </div>}
            {turn.error&&<div className={styles.error}><p>{turn.error}</p><Link to="/help" onClick={close}>Visit Help Centre</Link></div>}
          </div>)}
          {busy&&<div className={styles.thinking}><Loader2 size={17} className={styles.spinner}/> Searching Testkart…</div>}
        </div>
        {role&&<footer className={styles.footer}>
          <form className={styles.composer} onSubmit={e=>{e.preventDefault();void ask(draft);}}>
            <textarea ref={input} value={draft} maxLength={500} rows={2} onChange={e=>setDraft(e.target.value)} placeholder={remaining===0?"Daily limit reached":"Ask about Testkart…"} aria-label="Your question" disabled={remaining===0} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void ask(draft);}}}/>
            <button className={styles.send} type="submit" aria-label="Send question" disabled={busy||draft.trim().length<2||remaining===0}><Send size={17}/></button>
          </form>
          <div className={styles.footnote}><span>Don't share personal details.</span><span className={styles.quota}>{remaining!==null&&<span>{remaining} left today</span>}{(remaining===0||quotaError)&&<button type="button" onClick={refreshQuota} disabled={quotaBusy||busy}>{quotaBusy?"Checking…":"Check limit"}</button>}</span></div>
        </footer>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
export function AskAi({onLogin,marketplace=false}:Props){
  const {authState}=useAuth();
  const {pathname}=useLocation();
  // Never overlay checkout, tests in progress, course players or admin editing.
  if(/(?:^\/admin(?:\/|$)|\/checkout(?:\/|$)|^\/cart(?:\/|$)|\/portal(?:\/|$)|\/live-portal(?:\/|$)|\/attempt(?:\/|$)|\/take-test(?:\/|$)|\/results(?:\/|$)|\/payment(?:\/|$)|\/player(?:\/|$))/i.test(pathname))return null;
  if(authState.type==="loading"&&!marketplace)return null;
  const user=authState.type==="authenticated"?authState.user:null;
  if(authState.type==="authenticated"&&authState.impersonatorAdminId!=null)return null;
  if(user&&user.role!=="student"&&user.role!=="teacher")return null;
  return <Chat key={user?user.role+"-"+user.id:"guest"} role={user?.role==="student"||user?.role==="teacher"?user.role:null} onLogin={onLogin} marketplace={marketplace}/>;
}