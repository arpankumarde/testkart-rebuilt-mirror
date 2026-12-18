import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getBillingDetails } from "../endpoints/account/billing-details_GET.schema";
import {
  postBillingDetails,
  InputType as BillingDetailsInput,
} from "../endpoints/account/billing-details_POST.schema";
import { postBillingState, InputType as BillingStateInput } from "../endpoints/account/billing-state_POST.schema";

import {useAuth} from "./useAuth";
export const BILLING_DETAILS_QUERY_KEY = ["account", "billing-details"] as const;
function useAccountBillingKey(){
  const {authState}=useAuth();
  return authState.type==="authenticated"
   ? [...BILLING_DETAILS_QUERY_KEY,authState.user.role,authState.user.id,authState.impersonatorAdminId??null] as const
   : [...BILLING_DETAILS_QUERY_KEY,"anonymous"] as const;
}

export const useBillingDetailsQuery = (options?: { enabled?: boolean }) => {
  return useQuery({
    queryKey: useAccountBillingKey(),
    queryFn: () => getBillingDetails(),
    enabled: options?.enabled ?? true,
  });
};

export const useUpdateBillingDetailsMutation = () => {
  const queryClient = useQueryClient();
  const key=useAccountBillingKey();
  return useMutation({
    mutationFn: (data: BillingDetailsInput) => postBillingDetails(data),
    onSuccess: (data) => {
      queryClient.setQueryData(key,data);
    },
  });
};

export const useUpdateBillingStateMutation = () => {
  const queryClient = useQueryClient();
  const key=useAccountBillingKey();
  return useMutation({
    mutationFn: (data: BillingStateInput) => postBillingState(data),
    onSuccess: (data) => {
      queryClient.setQueryData(key,data);
    },
  });
};
