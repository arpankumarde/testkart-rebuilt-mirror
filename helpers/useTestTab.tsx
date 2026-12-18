import { useEffect, useRef, useState } from "react";
import {examPopup,isExamWindow} from "./examWindow";

export function useTestTab(item: number, attempt: number | null, saved: number | undefined,
  resume: (id: number) => void, save: () => Promise<boolean>, leave: () => void, submitting: boolean) {
  const key = "testkart:open-test:" + item;
  const [dedicated, setDedicated] = useState(()=>isExamWindow(item));
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const locked = useRef(false);
  active.current = !!attempt && !submitting;
  useEffect(() => () => { active.current = false; }, []);
  useEffect(() => {
    try {
      const token = sessionStorage.getItem(key);
      if (!token || attempt || !saved) return;
      sessionStorage.removeItem(key);
      const [id, until] = token.split("|").map(Number);
      if (saved === id && Date.now() < until) {
        setDedicated(true);
        resume(id);
      }
    } catch { /* Manual resume remains available. */ }
  }, [key, attempt, saved, resume]);

  async function open() {
    if (locked.current || !active.current) return;
    const tab = examPopup(item);
    if (!tab) {
      window.alert("Allow pop-ups for this site to open the exam window.");
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      tab.document.title = "Opening test";
      tab.document.body.textContent = "Saving your answers and opening your test…";
      tab.opener = null;
      if (!(await save()) || !active.current || tab.closed) throw new Error();
      tab.sessionStorage.setItem(key, attempt + "|" + (Date.now() + 120000));
      tab.location.replace(window.location.href);
      leave();
    } catch {
      tab.close();
      locked.current = false;
      setBusy(false);
      if (active.current) window.alert("Could not move your test. Continue in this tab and try again.");
    }
  }
  return { open, busy, dedicated, attempt };
}