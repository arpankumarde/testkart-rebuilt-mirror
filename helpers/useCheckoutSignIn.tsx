import { createContext, useContext } from "react";
import type { User } from "./User";

/**
 * For a signed-out visitor pressing Pay: opens the OTP popup and, once a
 * student is signed in, runs the rest of the checkout. The callback still has
 * to pass usePurchaseDetailsGate, which asks for a missing name or state.
 * Resolves without running it when the visitor closes the popup or signs in
 * with a teacher account. Provided by CheckoutSignInProvider.
 */
export type CheckoutSignIn = (then: (user: User) => Promise<void>) => Promise<void>;

export const CheckoutSignInContext = createContext<CheckoutSignIn>(() => Promise.resolve());

export const useCheckoutSignIn = (): CheckoutSignIn => useContext(CheckoutSignInContext);