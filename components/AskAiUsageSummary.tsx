import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAskAiUsage } from "../endpoints/admin/ai-usage/ask-ai_GET.schema";
import { postAskAiLimits } from "../endpoints/admin/ai-usage/ask-ai-limits_POST.schema";
import { askAiLimitsSchema, MAX_ASK_AI_USER_LIMIT, MAX_ASK_AI_MODEL_LIMIT } from "../helpers/askAiLimits";
import styles from "./AskAiUsageSummary.module.css";
export function AskAiUsageSummary(){
  const queryClient=useQueryClient();
  const usage=useQuery({queryKey:["admin","ask-ai-usage"],queryFn:({signal})=>getAskAiUsage(signal),staleTime:60000});
  const d=usage.data;
  const [draft,setDraft]=useState<{userDailyLimit:string;dailyModelLimit:string}|null>(null);
  const values=d?(draft??{userDailyLimit:String(d.userDailyLimit),dailyModelLimit:String(d.dailyModelLimit)}):null;
  const parsed=values&&values.userDailyLimit.trim()!==""&&values.dailyModelLimit.trim()!==""?
    askAiLimitsSchema.safeParse({userDailyLimit:Number(values.userDailyLimit),dailyModelLimit:Number(values.dailyModelLimit)}):null;
  const dirty=!!(d&&parsed?.success&&(parsed.data.userDailyLimit!==d.userDailyLimit||parsed.data.dailyModelLimit!==d.dailyModelLimit));
  const mutation=useMutation({mutationFn:postAskAiLimits,onSuccess:(saved)=>{
    queryClient.setQueryData<Awaited<ReturnType<typeof getAskAiUsage>>>(["admin","ask-ai-usage"],old=>old?{...old,...saved}:old);
    setDraft(null);
    void queryClient.invalidateQueries({queryKey:["admin","ask-ai-usage"]});
  }});
  return <section className={styles.panel} aria-label="Ask AI usage">
    <header><h2>Ask AI</h2><p>Product discovery and support · Today (IST)</p></header>
    {usage.isLoading?<p>Loading usage…</p>:usage.error?<p>Couldn't load Ask AI usage. <button onClick={()=>void usage.refetch()}>Retry</button></p>:d&&<>
      <div className={styles.metrics}>
        <div><span>Requests today</span><strong>{d.requests.toLocaleString("en-IN")}</strong></div>
        <div><span>Active users today</span><strong>{d.activeUsers.toLocaleString("en-IN")}</strong></div>
        <div><span>AI attempts today</span><strong>{d.modelAttempts.toLocaleString("en-IN")} / {d.dailyModelLimit}</strong></div>
        <div><span>Requests · 7 days</span><strong>{d.requests7d.toLocaleString("en-IN")}</strong></div>
      </div>
      <p className={styles.note}>{d.modelAttempts7d} AI attempts in the last 7 days. Product discovery does not need a model call. No chat transcripts are stored.</p>
      {values&&<form className={styles.settings} onSubmit={event=>{event.preventDefault();if(dirty&&parsed?.success&&!mutation.isPending)mutation.mutate(parsed.data);}}>
        <div className={styles.settingsHeader}><h3>Daily limits</h3><p>Reset at midnight IST. Changes apply to new requests without resetting today's usage.</p></div>
        <div className={styles.fields}>
          <label>Questions per user per day
            <input type="number" min={0} max={MAX_ASK_AI_USER_LIMIT} step={1} required value={values.userDailyLimit} disabled={mutation.isPending}
              onChange={e=>{mutation.reset();setDraft({...values,userDailyLimit:e.target.value});}}/>
            <span>Applies to students and teachers. Set 0 to pause Ask AI.</span>
          </label>
          <label>Platform AI attempts per day
            <input type="number" min={0} max={MAX_ASK_AI_MODEL_LIMIT} step={1} required value={values.dailyModelLimit} disabled={mutation.isPending}
              onChange={e=>{mutation.reset();setDraft({...values,dailyModelLimit:e.target.value});}}/>
            <span>Caps AI model requests. Set 0 to serve only catalogue results and help links.</span>
          </label>
        </div>
        <div className={styles.actions}>
          <button type="submit" className={styles.save} disabled={!dirty||mutation.isPending}>{mutation.isPending?"Saving…":"Save limits"}</button>
          {mutation.isSuccess&&<span className={styles.success} role="status">Limits saved.</span>}
          {mutation.error&&<span className={styles.error} role="alert">{mutation.error instanceof Error?mutation.error.message:"Couldn't save limits."}</span>}
        </div>
      </form>}
    </>}
  </section>;
}