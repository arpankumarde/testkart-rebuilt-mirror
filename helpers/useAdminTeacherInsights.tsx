import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AnalyticsRange } from "./teacherAnalyticsTime";
import { getAdminTeacherInsights } from "../endpoints/admin/teachers/insights_GET.schema";

export const ADMIN_TEACHER_INSIGHTS_QUERY_KEY = ["admin", "teacher-insights"] as const;

export const useAdminTeacherInsights = (teacherId: number | null, range: AnalyticsRange) =>
  useQuery({
    queryKey: [...ADMIN_TEACHER_INSIGHTS_QUERY_KEY, teacherId, range],
    queryFn: () => getAdminTeacherInsights({ teacherId: teacherId!, range }),
    enabled: teacherId !== null && teacherId > 0,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: true,
    placeholderData: (previous, previousQuery) =>
      previousQuery && previousQuery.queryKey[2] === teacherId ? previous : undefined,
  });

export const useRefreshAdminTeacherInsights = () => {
  const queryClient = useQueryClient();
  return (teacherId: number) =>
    queryClient.invalidateQueries({ queryKey: [...ADMIN_TEACHER_INSIGHTS_QUERY_KEY, teacherId] });
};
