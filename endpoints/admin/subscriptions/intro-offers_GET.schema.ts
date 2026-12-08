import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type IntroOfferStatus = "open" | "used" | "revoked" | "expired";

export type IntroOfferView = {
  id: number;
  teacherId: number;
  teacherName: string;
  teacherEmail: string | null;
  planId: number;
  planName: string;
  planPrice: number;
  planCycle: "quarterly" | "yearly";
  price: number;
  status: IntroOfferStatus;
  expiresAt: Date;
  createdAt: Date;
  grantedBy: string;
  note: string | null;
  usedAt: Date | null;
  revokedAt: Date | null;
  revokedBy: string | null;
};

export type OfferablePlan = { id: number; name: string; price: number; billingCycle: "quarterly" | "yearly" };

export type OutputType = {
  offers: IntroOfferView[];
  plans: OfferablePlan[];
};

export const getAdminIntroOffers = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/subscriptions/intro-offers`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};