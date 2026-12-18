import { z } from "zod";
import superjson from "superjson";
import type { SignupDetail } from "../../../helpers/signupOrigin";
import type { OrderPlatform } from "../../../helpers/orderAttribution";

export const schema = z.object({ studentId: z.coerce.number().int().positive() });
export type InputType = z.infer<typeof schema>;

export type OutputType = {
  signup: SignupDetail | null;
  contact: {
    emailVerified: boolean;
    emailBounced: boolean;
    mobileVerified: boolean;
    whatsappNumber: string | null;
    state: string | null;
  };
  activity: {
    lastSignIn: Date | null;
    lastActivity: Date | null;
    signInMethods: string[];
    googleConnected: boolean;
    testsTaken: number;
    lastTestAt: Date | null;
  };
  orders: {
    paid: number;
    free: number;
    totalSpent: number;
    lastPaidAt: Date | null;
    lastPlatform: OrderPlatform | null;
  };
};

export async function getAdminStudentDetail(input: InputType, init?: RequestInit): Promise<OutputType> {
  const res = await fetch("/_api/admin/students/detail?studentId=" + input.studentId, init);
  const data = superjson.parse<OutputType & { error?: string }>(await res.text());
  if (!res.ok) throw new Error(data.error || "Could not load the student");
  return data;
}