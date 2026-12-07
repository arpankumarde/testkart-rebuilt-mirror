import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";
import { getAdminTeacherPlanLimits } from "../endpoints/admin/teachers/plan-limits_GET.schema";
import { postAdminTeacherPlanLimits } from "../endpoints/admin/teachers/plan-limits_POST.schema";
import { hasLimitOverrides } from "./planLimits";

const KEY = "admin-teacher-plan-limits";

export const useAdminTeacherPlanLimitsQuery = (teacherId: number | null) =>
  useQuery({
    queryKey: [KEY, teacherId],
    queryFn: () => getAdminTeacherPlanLimits({ teacherId: teacherId! }),
    enabled: teacherId !== null,
    staleTime: 0,
  });

export const useAdminSetTeacherPlanLimitsMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postAdminTeacherPlanLimits,
    onSuccess: (data) => {
      queryClient.setQueryData([KEY, data.teacherId], data);
      toast.success(
        hasLimitOverrides(data.overrides)
          ? "Custom limits saved for this teacher."
          : `Limits reset to the ${data.planBaseName} plan.`
      );
    },
    onError: (error) => {
      toast.error(parseErrorMessage(error) || "Could not save the limits.");
    },
  });
};