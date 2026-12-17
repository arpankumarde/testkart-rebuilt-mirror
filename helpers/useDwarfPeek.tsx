import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useLocation } from "react-router-dom";
import { giftsGone, isPeekPath } from "./luckyDwarfs";
import { useAuth } from "./useAuth";
import { useLuckyDwarfCampaign } from "./useLuckyDwarf";

/** The page settles before anyone appears, and the campaign check stays out of its first load. */
const ARRIVE_AFTER_MS = 2000;

/** Whether to invite this visitor to the lucky dwarf game here: until they have opened their gift. */
export function useDwarfInvite(): boolean {
  const { pathname } = useLocation();
  const { authState } = useAuth();
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), ARRIVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const notStudent = authState.type === "authenticated" && authState.user.role !== "student";
  const wanted = settled && !notStudent && isPeekPath(pathname);
  const { data } = useLuckyDwarfCampaign(wanted);
  const view = data?.active;
  return wanted && !!view && !view.viewer.spin && !giftsGone(view);
}

/** Section spots now on screen, first come first. Only the first one's dwarf is up, so nobody competes. */
let onScreen: object[] = [];
const listeners = new Set<() => void>();
const changeOnScreen = (next: object[]) => {
  onScreen = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether a dwarf is up behind a page section, so the one at the screen's edge can duck out. */
export const useSectionDwarfUp = () => useSyncExternalStore(subscribe, () => onScreen.length > 0, () => false);

/** Brings a section's dwarf up while its spot is on screen and no other section's is up. */
export function useSectionDwarf(spot: RefObject<HTMLElement | null>): boolean {
  const self = useRef({}).current;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!spot.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[entries.length - 1].intersectionRatio >= 0.7),
      { threshold: [0, 0.7] }
    );
    observer.observe(spot.current);
    return () => observer.disconnect();
  }, [spot]);
  useEffect(() => {
    if (!visible) return;
    changeOnScreen([...onScreen, self]);
    return () => changeOnScreen(onScreen.filter((other) => other !== self));
  }, [visible, self]);
  return useSyncExternalStore(subscribe, () => onScreen[0] === self, () => false);
}