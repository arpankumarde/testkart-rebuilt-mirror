import { z } from "zod";

/** Read from the query string. The posted PayU form fields are ignored. */
export const schema = z.object({
  orderId: z.coerce.number().int().positive(),
});

export type InputType = z.infer<typeof schema>;

// Answers with a redirect to the app, not JSON, and only the app's checkout WebView posts here,
// so there is no client-side fetch helper.