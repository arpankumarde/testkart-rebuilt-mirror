import { sql } from "kysely";

/**
 * Historical product list value granted through confirmed sponsorships, not revenue.
 * Use the price captured at sponsorship, not today's catalogue price. Exclude
 * unconfirmed, failed, cancelled, refunded and sandbox orders.
 */
export const sponsoredProductValueRows = sql`
  SELECT tse.enrolled_at, tse.test_price AS product_value
  FROM teacher_sponsored_enrollments tse
  INNER JOIN orders o ON o.id = tse.order_id
  WHERE o.status = 'completed'
    AND o.gateway_env IS DISTINCT FROM 'sandbox'
    AND tse.payment_method IN ('fee_waived', 'balance_deduction', 'online_payment')
`;
