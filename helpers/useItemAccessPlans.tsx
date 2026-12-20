import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAccessPlansItem, type InputType } from "../endpoints/access-plans/item_GET.schema";
import { useAuth } from "./useAuth";
import type { AccessPlan } from "./accessPlans";

/*
 * Access plans on a public item page. The picker and every buy button on the
 * page share the student's chosen plan through useChosenAccessPlan, keyed by
 * item, so a sidebar, a sticky mobile bar and the picker always agree.
 */

type Kind = InputType["contentType"];

export const itemAccessPlansKey = (kind: Kind, id: number) => ["accessPlans", "item", kind, id];

export function useItemAccessPlans(kind: Kind, id: number | null | undefined) {
  const { authState } = useAuth();
  const active = typeof id === "number" && id > 0;
  return useQuery({
    queryKey: [...itemAccessPlansKey(kind, id ?? 0), authState.type === "authenticated" ? authState.user.id : 0],
    queryFn: () => getAccessPlansItem({ contentType: kind, contentId: id as number }),
    enabled: active && authState.type !== "loading",
    staleTime: 60 * 1000,
    // Signing in on the page reloads this item's plans; keep them on screen meanwhile, so the pick and its price stay put.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === kind && previousQuery.queryKey[3] === id ? previous : undefined,
  });
}

const chosen = new Map<string, number | null>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The plan id picked on this page (null = the main plan, undefined = not picked yet). */
export function useChosenAccessPlan(kind: Kind, id: number | null | undefined): [number | null | undefined, (planId: number | null) => void] {
  const key = `${kind}:${id ?? 0}`;
  const value = useSyncExternalStore(subscribe, () => (chosen.has(key) ? chosen.get(key) : undefined), () => undefined);
  const set = (planId: number | null) => {
    chosen.set(key, planId);
    listeners.forEach((l) => l());
  };
  return [value, set];
}

/** The plan to buy: the student's pick, else the main plan. */
export function selectedPlan(plans: AccessPlan[], chosenId: number | null | undefined): AccessPlan | null {
  if (plans.length === 0) return null;
  if (chosenId !== undefined) {
    const match = plans.find((p) => p.id === chosenId);
    if (match) return match;
  }
  return plans.find((p) => p.id === null) ?? plans[0];
}

/** The cart already holds the item, but on a different plan than the one picked. */
export const cartPlanDiffers = (
  line: { accessPlanId: number | null } | undefined,
  input: { accessPlanId?: number | null; multiple: boolean },
): boolean => !!line && input.multiple && (line.accessPlanId ?? null) !== (input.accessPlanId ?? null);

/** What a buy button sends: the plan id when the item has more than one plan. */
export function useCartPlanInput(kind: Kind, id: number | null | undefined): { accessPlanId?: number | null; multiple: boolean } {
  const { data } = useItemAccessPlans(kind, id);
  const [chosenId] = useChosenAccessPlan(kind, id);
  const plans = data?.plans ?? [];
  if (plans.length <= 1) return { multiple: false };
  return { accessPlanId: selectedPlan(plans, chosenId)?.id ?? null, multiple: true };
}
