import { z } from "zod";

/**
 * Cashfree posts plain JSON, not superjson, and the handler reads the raw body to check its signature.
 * Payment events carry data.order, refund events data.refund (or data.auto_refund), disputes data.dispute.
 */
const id = z.union([z.string(), z.number()]).transform(String);

export const schema = z.object({
  type: z.string(),
  data: z
    .object({
      order: z.object({ order_id: z.string() }).passthrough().optional(),
      refund: z
        .object({ order_id: z.string(), refund_id: z.string(), refund_status: z.string().optional(), status_description: z.string().nullish(), cf_refund_id: id.optional() })
        .passthrough()
        .optional(),
      auto_refund: z.object({ order_id: z.string() }).passthrough().optional(),
      dispute: z
        .object({
          dispute_id: id,
          dispute_type: z.string().nullish(),
          dispute_status: z.string().nullish(),
          dispute_amount: z.union([z.number(), z.string()]).nullish(),
          reason_description: z.string().nullish(),
          respond_by: z.string().nullish(),
        })
        .passthrough()
        .optional(),
      order_details: z.object({ order_id: z.string() }).passthrough().optional(),
    })
    .passthrough(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = { received: true };
