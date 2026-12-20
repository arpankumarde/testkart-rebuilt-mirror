import { useSyncExternalStore } from "react";
import { GUEST_CART_KINDS, MAX_GUEST_CART_ITEMS, sameCartItem, type GuestCartKind, type GuestCartRef } from "./guestCartRef";

/*
 * A signed-out visitor's cart. It lives in this browser, is priced by
 * cart/guest, and moves into the account's cart right after sign-in
 * (helpers/mergeGuestCart). The mobile app does not use it.
 */

export type GuestCartItem = GuestCartRef & { addedAt: number };

const KEY = "tk_guest_cart";
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const EMPTY: GuestCartItem[] = [];

// Used when the browser blocks storage: the cart then lasts until the tab is reloaded.
let memory: string | null = null;

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

const isPlan = (value: unknown) => value === undefined || value === null || (Number.isInteger(value) && Number(value) > 0);

function parse(raw: string | null): GuestCartItem[] {
  if (!raw) return EMPTY;
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return EMPTY;
    const now = Date.now();
    return list.filter(
      (i): i is GuestCartItem =>
        !!i &&
        (GUEST_CART_KINDS as readonly string[]).includes(i.kind) &&
        Number.isInteger(i.id) &&
        i.id > 0 &&
        isPlan(i.accessPlanId) &&
        typeof i.addedAt === "number" &&
        now - i.addedAt < MAX_AGE_MS
    );
  } catch {
    return EMPTY;
  }
}

// One array per stored value, so useSyncExternalStore sees the same snapshot until the cart changes.
let snapshot: { raw: string | null; items: GuestCartItem[] } = { raw: null, items: EMPTY };

export function readGuestCart(): GuestCartItem[] {
  const raw = readRaw();
  if (raw !== snapshot.raw) snapshot = { raw, items: parse(raw) };
  return snapshot.items;
}

const listeners = new Set<() => void>();

export function writeGuestCart(items: GuestCartItem[]) {
  const raw = items.length === 0 ? null : JSON.stringify(items);
  memory = null;
  try {
    if (raw === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, raw);
  } catch {
    memory = raw;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The visitor's cart, kept in step with every button on the page and with other tabs. */
export const useGuestCart = (): GuestCartItem[] => useSyncExternalStore(subscribe, readGuestCart, () => EMPTY);

/**
 * The cart with one more item. Like cart/add: an item already there stays in
 * place, and changes its plan only when one is given. Throws when full.
 */
export function withGuestCartItem(items: GuestCartItem[], ref: GuestCartRef, now = Date.now()): GuestCartItem[] {
  if (items.some((i) => sameCartItem(i, ref))) {
    if (ref.accessPlanId === undefined) return items;
    return items.map((i) => (sameCartItem(i, ref) ? { ...i, accessPlanId: ref.accessPlanId } : i));
  }
  if (items.length >= MAX_GUEST_CART_ITEMS) {
    throw new Error(`Your cart can hold ${MAX_GUEST_CART_ITEMS} items. Remove one to add another.`);
  }
  return [...items, { ...ref, addedAt: now }];
}

export function removeGuestCartItems(done: { kind: GuestCartKind; id: number }[]) {
  writeGuestCart(readGuestCart().filter((i) => !done.some((d) => sameCartItem(d, i))));
}