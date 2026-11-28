import { useQuery } from "@tanstack/react-query";
import { getExamEducators } from "../endpoints/exams/educators_GET.schema";

// pages/exams.$examSlug.prefetch.ts fills the same key on the server render.
export const useExamEducatorsQuery = (examSlug: string | undefined) =>
  useQuery({
    queryKey: ["exam-educators", examSlug],
    queryFn: () => getExamEducators({ examSlug: examSlug as string }),
    enabled: !!examSlug,
    staleTime: 5 * 60 * 1000,
  });