import {useEffect,useState} from "react";
import {istCalendarDate,istStart} from "./istReporting";

// Refresh relative date filters at IST midnight, including after tab suspension.
export function useIstDay(){
  const [day,setDay]=useState(()=>istCalendarDate());
  useEffect(()=>{
    let timer:number;
    const update=()=>{
      window.clearTimeout(timer);
      const current=istCalendarDate();
      setDay(current);
      timer=window.setTimeout(update,Math.max(100,istStart(current,1).getTime()-Date.now()+50));
    };
    update();
    document.addEventListener("visibilitychange",update);
    return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",update);};
  },[]);
  return day;
}