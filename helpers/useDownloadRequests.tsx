import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { postStudentDownloadRequest } from "../endpoints/student/shop/download-request_POST.schema";
import { getTeacherDownloadRequests } from "../endpoints/teacher/download-requests_GET.schema";
import { postTeacherDownloadRequestDecision } from "../endpoints/teacher/download-requests/decide_POST.schema";
import { STUDENT_PURCHASES_QUERY_KEY } from "./useShopQuery";

const TEACHER_KEY = ["teacherDownloadRequests"] as const;

export const useSendDownloadRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postStudentDownloadRequest,
    onSuccess: () => toast.success("Request sent to your teacher."),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STUDENT_PURCHASES_QUERY_KEY }),
  });
};

export const useTeacherDownloadRequests = () =>
  useQuery({ queryKey: TEACHER_KEY, queryFn: () => getTeacherDownloadRequests() });

export const useDecideDownloadRequest = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postTeacherDownloadRequestDecision,
    onSuccess: (_data, { decision }) =>
      toast.success(decision === "approved" ? "Downloads are now on for this note." : "Download requests declined for this note."),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TEACHER_KEY }),
  });
};