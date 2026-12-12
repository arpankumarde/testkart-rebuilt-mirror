import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { postStudentCourseDownload } from "../endpoints/student/course/download_POST.schema";

export function useCoursePdfDownload() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof postStudentCourseDownload>[0]) => postStudentCourseDownload(input),
    onSuccess: ({ downloadUrl }) => {
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
    },
    onError: (error) => {
      toast.error(error.message || "Could not download this PDF. Please try again.");
      void queryClient.invalidateQueries({ queryKey: ["reader", "info"] });
    },
  });
}

