import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminSubscriptionBilling } from "../endpoints/admin/subscriptions/billing_GET.schema";
import { getAdminSubscriptionBillingHistory } from "../endpoints/admin/subscriptions/billing-history_GET.schema";
import { postAdminMandatesRetryCharge } from "../endpoints/admin/mandates/retry-charge_POST.schema";
import { postAdminMandatesSendNotice } from "../endpoints/admin/mandates/send-notice_POST.schema";
import { postAdminMandatesRevoke } from "../endpoints/admin/mandates/revoke_POST.schema";
import { postAdminMandatesOverride } from "../endpoints/admin/mandates/override_POST.schema";
import { postAdminMandatesUpdateAdmin } from "../endpoints/admin/mandates/update-admin_POST.schema";

export const ADMIN_BILLING_QUERY_KEY = ["admin", "subscriptions", "billing"] as const;

export const useAdminSubscriptionBilling = () =>
  useQuery({
    queryKey: ADMIN_BILLING_QUERY_KEY,
    queryFn: () => getAdminSubscriptionBilling(),
    refetchOnMount: true,
  });

export const useAdminSubscriptionBillingHistory = (teacherId: number | null) =>
  useQuery({
    queryKey: [...ADMIN_BILLING_QUERY_KEY, "history", teacherId],
    queryFn: () => getAdminSubscriptionBillingHistory({ teacherId: teacherId as number }),
    enabled: teacherId !== null,
    refetchOnMount: true,
  });

/* Every billing write refreshes the people list, the open history and the old mandates list. */
const useBillingMutation = <TInput, TOutput>(mutationFn: (input: TInput) => Promise<TOutput>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "mandates"] });
    },
  });
};

export const useBillingSendNotice = () => useBillingMutation(postAdminMandatesSendNotice);
export const useBillingCharge = () => useBillingMutation(postAdminMandatesRetryCharge);
export const useBillingStopAutopay = () => useBillingMutation(postAdminMandatesRevoke);
export const useBillingSetAmount = () => useBillingMutation(postAdminMandatesOverride);
export const useBillingUpdateNote = () => useBillingMutation(postAdminMandatesUpdateAdmin);
