import { useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { toast } from "sonner";
import { getTeacherAccessPlans, type InputType as GetInput } from "../endpoints/teacher/access-plans/get_GET.schema";
import { postTeacherAccessPlansSave, type InputType as SaveInput } from "../endpoints/teacher/access-plans/save_POST.schema";
import { parseErrorMessage } from "./parseErrorMessage";

export const ACCESS_PLANS_QUERY_KEY = ["teacher", "accessPlans"] as const;

// Every teacher console query key starts with "teacher"; lists show prices too.
const isTeacherQuery = (query: Query) =>
  typeof query.queryKey[0] === "string" && query.queryKey[0].startsWith("teacher");

export function useAccessPlans(contentType: GetInput["contentType"], contentId: number | null | undefined) {
  const active = typeof contentId === "number" && Number.isInteger(contentId) && contentId > 0;
  return useQuery({
    queryKey: [...ACCESS_PLANS_QUERY_KEY, contentType, contentId],
    queryFn: () => getTeacherAccessPlans({ contentType, contentId: contentId as number }),
    enabled: active,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
}

export function useSaveAccessPlans() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveInput) => postTeacherAccessPlansSave(input),
    onSuccess: (data, input) => {
      queryClient.setQueryData([...ACCESS_PLANS_QUERY_KEY, input.contentType, input.contentId], data);
      toast.success("Access plans saved", { description: "They apply to new purchases. Students who already bought keep their dates." });
      return queryClient.invalidateQueries({ predicate: isTeacherQuery });
    },
    onError: (error: unknown) => {
      toast.error("Could not save the access plans", { description: parseErrorMessage(error) });
    },
  });
}
