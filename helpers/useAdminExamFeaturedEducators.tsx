import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminExamFeaturedEducators } from "../endpoints/admin/exams/featured-educators/list_GET.schema";
import {
  postAdminSaveExamFeaturedEducators,
  type InputType as SaveInput,
} from "../endpoints/admin/exams/featured-educators/save_POST.schema";

export const adminExamFeaturedEducatorsKey = (examId: number | null) =>
  ["admin", "exam-featured-educators", examId] as const;

export const useAdminExamFeaturedEducatorsQuery = (examId: number | null) =>
  useQuery({
    queryKey: adminExamFeaturedEducatorsKey(examId),
    queryFn: () => getAdminExamFeaturedEducators({ examId: examId as number }),
    enabled: examId !== null,
    refetchOnMount: "always",
  });

export const useSaveExamFeaturedEducatorsMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveInput) => postAdminSaveExamFeaturedEducators(input),
    onSuccess: (_result, input) => {
      queryClient.invalidateQueries({ queryKey: adminExamFeaturedEducatorsKey(input.examId) });
      queryClient.invalidateQueries({ queryKey: ["exam-educators"] });
    },
  });
};