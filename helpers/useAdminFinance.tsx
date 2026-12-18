import {useIstDay} from "./useIstDay";
import { useQuery } from "@tanstack/react-query";
import { getAdminFinanceSummary, InputType } from "../endpoints/admin/finance/summary_GET.schema";

export const ADMIN_FINANCE_QUERY_KEY = "admin-finance";

export const useAdminFinanceSummaryQuery = (params: InputType) => {
  const day=useIstDay();
  return useQuery({
    queryKey: [ADMIN_FINANCE_QUERY_KEY, params, "ist-v3", ["all","custom"].includes(params.period) ? null : day],
    queryFn: () => getAdminFinanceSummary(params),
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });
};