import { useSyncExternalStore } from "react";
import { postCartAdd } from "../endpoints/cart/add_POST.schema";
import { readGuestCart, removeGuestCartItems, type GuestCartItem } from "./guestCart";
import type { GuestCartKind, GuestCartRef } from "./guestCartRef";
import { trackFunnelEvent } from "./trackFunnelEvent";

export type GuestCartMerge = {
  added: number;
  /** Items the account cannot take (already owned, no longer on sale), with the server's reason. */
  refused: { kind: GuestCartKind; id: number; reason: string }[];
  /** Items that could not be moved because the request failed. They stay in the browser. */
  kept: number;
};

export const cartAddInput = ({ kind, id, accessPlanId }: GuestCartRef) => ({
  ...(kind === "test"
    ? { mockTestId: id }
    : kind === "course"
      ? { courseId: id }
      : kind === "bundle"
        ? { bundleId: id }
        : { digitalProductId: id }),
  ...(accessPlanId === undefined ? {} : { accessPlanId }),
});

/** A dropped connection, an error page or a server fault, as opposed to cart/add saying no. */
const isRequestFailure = (error: unknown) =>
  error instanceof TypeError || error instanceof SyntaxError || (error instanceof Error && error.message === "Failed to add item to cart.");

async function addToAccount(item: GuestCartItem) {
  try {
    await postCartAdd(cartAddInput(item));
  } catch (error) {
    // The plan was withdrawn after it was picked: take the main plan. The cart shows its price before paying.
    if (!item.accessPlanId || isRequestFailure(error) || !(error instanceof Error && /access plan/i.test(error.message))) throw error;
    await postCartAdd(cartAddInput({ ...item, accessPlanId: null }));
  }
}

async function merge(): Promise<GuestCartMerge> {
  const items = readGuestCart();
  const result: GuestCartMerge = { added: 0, refused: [], kept: 0 };
  const settled: GuestCartItem[] = [];
  for (const item of items) {
    try {
      await addToAccount(item);
      result.added += 1;
      settled.push(item);
    } catch (error) {
      if (isRequestFailure(error)) {
        result.kept += 1;
        continue;
      }
      result.refused.push({ kind: item.kind, id: item.id, reason: error instanceof Error ? error.message : "It could not be added." });
      settled.push(item);
    }
  }
  if (settled.length > 0) removeGuestCartItems(settled);
  if (result.added > 0) trackFunnelEvent("guest_cart_merged", undefined, { added: result.added, kept: items.length });
  return result;
}

let running: Promise<GuestCartMerge> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/**
 * Moves the visitor's cart into the cart of the student who just signed in.
 * GuestCartSync and the checkout both ask for this; they share one run.
 */
export function mergeGuestCart(): Promise<GuestCartMerge> {
  if (!running) {
    running = merge().finally(() => {
      running = null;
      notify();
    });
    notify();
  }
  return running;
}

/** True while items are on their way into the account's cart, which reads as empty until they arrive. */
export const useGuestCartMerging = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => running !== null,
    () => false
  );