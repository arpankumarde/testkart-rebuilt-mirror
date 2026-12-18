import React from "react";
import { SiClaude, SiPerplexity } from "react-icons/si";
import { RiOpenaiFill } from "react-icons/ri";
import { FcGoogle } from "react-icons/fc";
import { ArrowUpRight } from "lucide-react";
import { aiDestinations, salesAiUrl, salesPrompts } from "../helpers/salesAi";
import { trackGTMEvent } from "../helpers/trackGTMEvent";
import styles from "./AskTestkartAI.module.css";

const icons = {ChatGPT:RiOpenaiFill, Claude:SiClaude, Perplexity:SiPerplexity, "Google AI Mode":FcGoogle};

export function AskTestkartAI({page}:{page:string}) {
  const prompt = salesPrompts[page];
  if (!prompt) return null;
  return <aside className={styles.bar} aria-label="Ask AI about Testkart">
    <strong>Ask AI about Testkart</strong>
    <div className={styles.actions}>
      {(Object.keys(aiDestinations) as Array<keyof typeof aiDestinations>).map(provider=>{
        const Icon=icons[provider];
        const track=()=>trackGTMEvent({event:"ask_ai_click",ai_provider:provider,page_path:page});
        return <a key={provider} data-provider={provider}
          aria-label={`Ask ${provider} about Testkart (opens in a new tab)`}
          href={salesAiUrl(provider,prompt)} target="_blank" rel="noopener noreferrer nofollow"
          onClick={track} onAuxClick={e=>{if(e.button===1)track();}}>
          <Icon size={19} aria-hidden="true" />
          {provider}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>;
      })}
    </div>
  </aside>;
}