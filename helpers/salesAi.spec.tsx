import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AskTestkartAI } from "../components/AskTestkartAI";
import { aiDestinations,salesAiUrl,salesPrompts } from "./salesAi";
describe("Sales AI links",()=>{
 it("uses the exact white-label request",()=>{
  expect(salesPrompts["/white-label"]).toBe("I run a coaching institute in India and want a white label LMS. Read https://testkart.in/white-label and explain its features, pricing and limitations, and who it suits.");
 });
 it("has a distinct prompt per route",()=>{
  expect(new Set(Object.values(salesPrompts)).size).toBe(Object.keys(salesPrompts).length);
 });
 for(const [path,prompt] of Object.entries(salesPrompts)){
  it("renders four accessible provider links for "+path,()=>{
   expect(prompt).toContain("https://testkart.in"+path+" ");
   const html=renderToStaticMarkup(<AskTestkartAI page={path}/>);
   expect(html.match(/target="_blank"/g)?.length).toBe(4);
   expect(html.match(/noopener noreferrer/g)?.length).toBe(4);
   for(const provider of Object.keys(aiDestinations) as (keyof typeof aiDestinations)[]){
    const url=salesAiUrl(provider,prompt);
    expect(new URL(url).searchParams.get("q")).toBe(prompt);
    expect(html).toContain(url.replace(/&/g,"&amp;"));
    expect(html).toContain("Ask "+provider+" about Testkart");
    if(provider==="Google AI Mode")expect(new URL(url).searchParams.get("udm")).toBe("50");
   }
  });
 }
});