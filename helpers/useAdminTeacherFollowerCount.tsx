import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";
import { getAdminTeacherFollowerCount } from "../endpoints/admin/teachers/follower-count_GET.schema";
import { postAdminTeacherFollowerCount } from "../endpoints/admin/teachers/follower-count_POST.schema";

const ADMIN_TEACHER_FOLLOWER_COUNT_QUERY_KEY = "admin-teacher-follower-count";

export const useAdminTeacherFollowerCountQuery = (teacherId: number | null) =>
  useQuery({
    queryKey: [ADMIN_TEACHER_FOLLOWER_COUNT_QUERY_KEY, teacherId],
    queryFn: () => getAdminTeacherFollowerCount({ teacherId: teacherId! }),
    enabled: teacherId !== null,
    staleTime: 0,
  });

export const useAdminSetTeacherFollowerCountMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: postAdminTeacherFollowerCount,
    onSuccess: (data) => {
      queryClient.setQueryData([ADMIN_TEACHER_FOLLOWER_COUNT_QUERY_KEY, data.teacherId], data);
      toast.success(
        data.override === null
          ? `Reset to the real count: ${data.actual.toLocaleString("en-IN")} followers shown.`
          : `Saved: ${data.override.toLocaleString("en-IN")} followers shown publicly.`
      );
    },
    onError: (error) => {
      toast.error(parseErrorMessage(error) || "Could not save the follower count.");
    },
  });
};