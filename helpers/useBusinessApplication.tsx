import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getTeacherBusinessApplicationStatus } from "../endpoints/teacher/business-application/status_GET.schema";
import { postTeacherBusinessApplicationApply } from "../endpoints/teacher/business-application/apply_POST.schema";
import { getAdminBusinessApplications } from "../endpoints/admin/business-applications/list_GET.schema";
import {
  postAdminBusinessApplicationUpdate,
  type InputType as UpdateInput,
} from "../endpoints/admin/business-applications/update_POST.schema";
import { parseErrorMessage } from "./parseErrorMessage";
import { ADMIN_PLANS_QUERY_KEY } from "./useAdminSubscriptionPlans";

const keys = {
  teacher: ["teacher", "business-application"] as const,
  admin: ["admin", "business-applications"] as const,
};

export const useBusinessApplicationQuery = () =>
  useQuery({ queryKey: keys.teacher, queryFn: () => getTeacherBusinessApplicationStatus(), staleTime: 60 * 1000 });

export const useApplyForBusinessMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (note?: string) => postTeacherBusinessApplicationApply({ note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.teacher });
      toast.success("Application sent", { description: "Our team will review your account and contact you." });
    },
    onError: (error) => toast.error("Could not send your application", { description: parseErrorMessage(error) }),
  });
};

export const useAdminBusinessApplicationsQuery = () =>
  useQuery({ queryKey: keys.admin, queryFn: () => getAdminBusinessApplications() });

export const useUpdateBusinessApplicationMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateInput) => postAdminBusinessApplicationUpdate(input),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: keys.admin });
      queryClient.invalidateQueries({ queryKey: ADMIN_PLANS_QUERY_KEY });
      toast.success(
        result.status === "approved"
          ? "Approved. The teacher can now pay for their plan."
          : result.status === "rejected"
            ? "Application rejected"
            : "Marked as contacted"
      );
    },
    onError: (error) => toast.error("Could not update the application", { description: parseErrorMessage(error) }),
  });
};