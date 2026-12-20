/*
 * How a signed-out visitor's cart names its items. Shared by the browser
 * (helpers/guestCart) and the server (helpers/guestCartServer).
 */

export const GUEST_CART_KINDS = ["test", "course", "digitalProduct", "bundle"] as const;
export type GuestCartKind = (typeof GUEST_CART_KINDS)[number];

export type GuestCartRef = {
  kind: GuestCartKind;
  id: number;
  /** null = the main plan. Left out by items saved before plans were kept; those buy the main plan too. */
  accessPlanId?: number | null;
};

export const MAX_GUEST_CART_ITEMS = 20;

export const sameCartItem = (a: { kind: string; id: number }, b: { kind: string; id: number }) =>
  a.kind === b.kind && a.id === b.id;

/**
 * A stable cartItemId for an item that has no cart_items row. Always negative,
 * so it can never be taken for a real row.
 */
export const guestCartItemId = (kind: GuestCartKind, id: number): number =>
  -(id * GUEST_CART_KINDS.length + GUEST_CART_KINDS.indexOf(kind));

/** The item behind a guest cartItemId, or null for a real cart row. */
export function guestCartRefOf(cartItemId: number): { kind: GuestCartKind; id: number } | null {
  if (cartItemId >= 0) return null;
  const index = -cartItemId % GUEST_CART_KINDS.length;
  return { kind: GUEST_CART_KINDS[index], id: (-cartItemId - index) / GUEST_CART_KINDS.length };
}