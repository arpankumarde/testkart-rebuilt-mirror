import React from "react";
import { Bookmark } from "lucide-react";
import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../helpers/useAuth";
import { savedQuestions } from "../endpoints/student/saved-questions_POST.schema";
import { Button } from "./Button";

export function useSavedCollection(){
 const {authState}=useAuth();
 const uid=authState.type==="authenticated" && authState.user.role==="student"?authState.user.id:null;
 const client=useQueryClient();
 const key=["savedQuestions",uid];
 const change=useMutation({
  mutationFn:({id,saved}:{id:number;saved:boolean})=>savedQuestions({action:"set",id,saved}),
  onSuccess:(_,v)=>{
   client.setQueryData<number[]>([...key,"ids"],old=>old && (v.saved?[...new Set([...old,v.id])]:old.filter(n=>n!==v.id)));
   void client.invalidateQueries({queryKey:[...key,"list"]});
  }
 });
 return {uid,key,change};
}
export function SaveQuestion({id}:{id:number}){
 const {uid,key,change}=useSavedCollection();
 const ids=useQuery({queryKey:[...key,"ids"],queryFn:async()=> (await savedQuestions({action:"ids"})).ids,enabled:!!uid,staleTime:60000,retry:1});
 if(!uid)return null;
 const saved=ids.data?.includes(id)??false;
 return <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
 <Button type="button" size="sm" variant="outline" aria-pressed={saved} disabled={ids.isLoading||change.isPending}
 onClick={()=>ids.isError?void ids.refetch():change.mutate({id,saved:!saved})}>
 <Bookmark size={16} fill={saved?"currentColor":"none"}/>{ids.isError?"Retry bookmarks":change.isPending?"Updating…":saved?"Saved":"Save Question"}</Button>
 {change.isError && <small role="alert">Couldn’t update. Try again.</small>}</div>;
}