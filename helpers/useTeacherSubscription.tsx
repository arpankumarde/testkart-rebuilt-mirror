import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getTeacherSubscriptionStatus } from "../endpoints/teacher/subscription/status_GET.schema";
import { getTeacherSubscriptionPlans } from "../endpoints/teacher/subscription/plans_GET.schema";
import { getTeacherSubscriptionHistory } from "../endpoints/teacher/subscription/history_GET.schema";
import { postTeacherSubscriptionCancel } from "../endpoints/teacher/subscription/cancel_POST.schema";
import { postTeacherSubscriptionSubscribe } from "../endpoints/teacher/subscription/subscribe_POST.schema";
import { postTeacherSubscriptionValidatePromo } from "../endpoints/teacher/subscription/validate-promo_POST.schema";
import { getTeacherSubscriptionUsage } from "../endpoints/teacher/subscription/usage_GET.schema";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";

export const subscriptionQueryKeys = {
  all: ["teacher", "subscription"] as const,
  status: () => [...subscriptionQueryKeys.all, "status"] as const,
  plans: () => [...subscriptionQueryKeys.all, "plans"] as const,
  history: () => [...subscriptionQueryKeys.all, "history"] as const,
  usage: () => [...subscriptionQueryKeys.all, "usage"] as const,
};

/** The plan's limits and what the account uses against them. */
export const useSubscriptionUsageQuery = (options?: { refetchOnMount?: boolean | "always"; enabled?: boolean }) => {
  return useQuery({
    queryKey: subscriptionQueryKeys.usage(),
    queryFn: () => getTeacherSubscriptionUsage(),
    staleTime: 60 * 1000,
    ...options,
  });
};

/**
 * Fetches the current subscription status for the authenticated teacher.
 */
export const useSubscriptionStatusQuery = () => {
  return useQuery({
    queryKey: subscriptionQueryKeys.status(),
    queryFn: getTeacherSubscriptionStatus,
    staleTime: 15 * 60 * 1000,
  });
};

/**
 * Fetches all available subscription plans.
 */
export const useSubscriptionPlansQuery = () => {
  return useQuery({
    queryKey: subscriptionQueryKeys.plans(),
    queryFn: getTeacherSubscriptionPlans,
    staleTime: 30 * 60 * 1000,
  });
};

/**
 * Fetches the subscription transaction history for the authenticated teacher.
 */
export const useSubscriptionHistoryQuery = (page: number, limit: number) => {
  return useQuery({
    queryKey: [...subscriptionQueryKeys.history(), page, limit],
    queryFn: () => getTeacherSubscriptionHistory({ page, limit }),
    staleTime: 15 * 60 * 1000,
  });
};

/**
 * Cancels the teacher's paid plan: renewal stops and any autopay mandate is
 * revoked, while the plan stays active until its end date.
 */
export const useCancelSubscriptionMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => postTeacherSubscriptionCancel({}),
    onSuccess: () => {
      // Covers the status, history and mandate queries.
      queryClient.invalidateQueries({
        queryKey: subscriptionQueryKeys.all,
      });
      toast.success("Subscription cancelled", {
        description: "You won't be charged again. Your plan stays active until the end of the current billing period.",
      });
    },
    onError: (error) => {
      console.error("Error cancelling subscription:", error);
      toast.error("Failed to cancel subscription", {
        description: parseErrorMessage(error) ||  "An unknown error occurred",
      });
    },
  });
};

/**
 * Subscribes to a plan (used for free plans or plan switches).
 */
export const useSubscribeToPlanMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: { planId: number; paymentMethod?: string }) =>
      postTeacherSubscriptionSubscribe(params),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: subscriptionQueryKeys.status(),
      });
      queryClient.invalidateQueries({
        queryKey: subscriptionQueryKeys.history(),
      });
    },
    onError: (error) => {
      console.error("Error subscribing to plan:", error);
      toast.error("Failed to subscribe to plan", {
        description: parseErrorMessage(error) ||  "An unknown error occurred",
      });
    },
  });
};

/**
 * Validates a promo code against a plan and returns the discount preview,
 * without applying it to anything yet - applying happens as part of the
 * actual checkout call (create-mandate or wallet-subscribe).
 */
export const useValidatePromoCodeMutation = () => {
  return useMutation({
    mutationFn: (params: { code: string; planId: number }) =>
      postTeacherSubscriptionValidatePromo(params),
  });
};