import { z } from "zod";
import superjson from "superjson";
import type { AdminOrderClient } from "../orders/search_POST.schema";
import type { SubmissionSource } from "../../../helpers/submissionClientInfo";

export const SUBMISSION_KINDS = ["form", "event", "message"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const SUBMISSIONS_PAGE_SIZE = 25;

export const schema = z.object({
  kind: z.enum(SUBMISSION_KINDS).nullish(),
  search: z.string().trim().max(100).nullish(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export type InputType = z.input<typeof schema>;

export type StoreSubmission = SubmissionSource & {
  /** Unique across the three kinds. */
  key: string;
  kind: SubmissionKind;
  createdAt: Date;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** The form or event; null for a contact message. */
  title: string | null;
  store: { handle: string; name: string } | null;
  orderId: number | null;
  amount: number;
  /** The order's status; null when nothing was charged. */
  paymentStatus: string | null;
  /** Null for submissions made before device details were saved. */
  client: AdminOrderClient | null;
};

export type OutputType = { rows: StoreSubmission[]; total: number };

export const getAdminStoreSubmissions = async (input: InputType, init?: RequestInit): Promise<OutputType> => {
  const { kind, search, page } = schema.parse(input);
  const params = new URLSearchParams({ page: String(page) });
  if (kind) params.set("kind", kind);
  if (search) params.set("search", search);
  const result = await fetch(`/_api/admin/store-submissions/list?${params}`, { method: "GET", ...init });
  if (!result.ok) {
    throw new Error(superjson.parse<{ error: string }>(await result.text()).error);
  }
  return superjson.parse<OutputType>(await result.text());
};