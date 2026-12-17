import { useEffect, useRef } from "react";
import { getSearchDemandEntry, searchDemandEntryKey, type SearchDemandEntry } from "./searchDemand";

// Public search submissions only. Send bounded, anonymous educational phrase batches.
let pending = new Map<string, SearchDemandEntry & { count: number }>();
let timer: ReturnType<typeof setTimeout> | undefined;
let lastFlush = 0;
let installed = false;
const MIN_INTERVAL = 15_000;
const MAX_BATCH = 20;
const FIRST_DELAY = 700;
function analyticsAllowed(): boolean {
  if (typeof window === "undefined" || navigator.webdriver || navigator.doNotTrack === "1" ||
      (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return false;
  const tracker = (window as Window & { flootAnalytics?: { getMode?: () => string } }).flootAnalytics;
  try { return tracker?.getMode?.() !== "off"; } catch { return true; }
}
function scheduleFlush() {
  if (timer !== undefined || !pending.size) return;
  timer = setTimeout(() => {
    timer = undefined;
    flush();
  }, Math.max(FIRST_DELAY, MIN_INTERVAL - (Date.now() - lastFlush)));
}
function flush(force = false) {
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  if (!pending.size) return;
  if (!analyticsAllowed()) { pending.clear(); return; }
  const now = Date.now();
  if (!force && now - lastFlush < MIN_INTERVAL) {
    scheduleFlush();
    return;
  }
  const entries = [...pending.values()];
  pending.clear();
  lastFlush = now;
  // No cookies, identifiers, unrestricted input, or retries.
  void fetch("/_api/analytics/search-demand", {
    method: "POST", credentials: "omit", keepalive: true, referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries }),
  }).then(res => {
    if (!res.ok) return;
    // Optional local signal only: let an already-open report refresh when this browser submits a batch.
    window.dispatchEvent(new Event("search-demand-updated"));
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("tk-search-demand-report");
      channel.postMessage("updated"); channel.close();
    }
  }).catch(() => {});
}
export function recordPublicSearch(raw: string, fallbackResource?: string) {
  if (!analyticsAllowed()) return;
  const demand = getSearchDemandEntry(raw, fallbackResource);
  if (!demand) return;
  const label = searchDemandEntryKey(demand);
  if (!label) return;
  if (!installed) {
    installed = true;
    window.addEventListener("pagehide", () => flush(true));
  }
  const currentTotal = [...pending.values()].reduce((sum, x) => sum + x.count, 0);
  if (currentTotal >= MAX_BATCH) return;
  const entry = pending.get(label);
  if (entry) entry.count++;
  else pending.set(label, { ...demand, count: 1 });
  scheduleFlush();
}
// This is used by public search forms, including admins testing those public surfaces.
export function useSearchDemand() { return recordPublicSearch; }

// For search-as-you-type listings, wait until the search settles. No analytics
// request on input events; Enter/blur commits a pending search once.
export function useSettledSearchDemand(fallbackResource?: string) {
  const candidate = useRef("");
  const settledTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTopic = useRef<string | null>(null);
  function cancelTimer() {
    if (settledTimer.current !== undefined) clearTimeout(settledTimer.current);
    settledTimer.current = undefined;
  }
  function commit(rawOverride?: string) {
    cancelTimer();
    const raw = rawOverride ?? candidate.current;
    candidate.current = "";
    const demand = getSearchDemandEntry(raw, fallbackResource);
    const label = demand ? searchDemandEntryKey(demand) : null;
    if (!label || label === lastTopic.current) return;
    lastTopic.current = label;
    recordPublicSearch(raw, fallbackResource);
  }
  function change(raw: string) {
    cancelTimer();
    candidate.current = raw;
    if (!raw.trim()) { lastTopic.current = null; return; }
    settledTimer.current = setTimeout(() => commit(), 1600);
  }
  useEffect(() => () => { cancelTimer(); candidate.current = ""; }, []);
  return { change, commit };
}
