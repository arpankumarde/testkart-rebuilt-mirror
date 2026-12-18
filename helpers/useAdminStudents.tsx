import { useQuery } from "@tanstack/react-query";
import { getAdminStudentsList } from "../endpoints/admin/students/list_GET.schema";
import type { SignupChannel } from "./signupOrigin";

export const ADMIN_STUDENTS_QUERY_KEY = "admin-students";

export const useAdminStudentsQuery = ({
  search = "",
  page = 1,
  sortBy,
  sortOrder,
  signupChannel,
}: {
  search?: string;
  page?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  signupChannel?: SignupChannel;
}) => {
  return useQuery({
    queryKey: [ADMIN_STUDENTS_QUERY_KEY, { search, page, sortBy, sortOrder, signupChannel }],
    queryFn: () =>
      getAdminStudentsList({
        search,
        page,
        limit: 20,
        sortBy: sortBy as any,
        sortOrder,
        signupChannel,
      }),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnMount: true,
  });
};