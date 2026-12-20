import { useSyncExternalStore } from "react";

/*
 * True from the moment a signed-out visitor presses Pay until that checkout
 * has started or stopped. StudentNameGate and GuestCartSync wait meanwhile:
 * the checkout asks for the name and moves the cart itself.
 */

let active = false;
const listeners = new Set<() => void>();

export const isCheckoutSignInActive = () => active;

export function setCheckoutSignInActive(value: boolean) {
  active = value;
  listeners.forEach((listener) => listener());
}

export const useCheckoutSignInActive = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isCheckoutSignInActive,
    () => false
  );