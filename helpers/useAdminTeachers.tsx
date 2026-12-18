import { useQuery } from "@tanstack/react-query";
import { getAdminTeachersList } from "../endpoints/admin/teachers/list_GET.schema";
import type { SignupChannel } from "./signupOrigin";

export const ADMIN_TEACHERS_QUERY_KEY = "admin-teachers";

export const useAdminTeachersQuery = ({
  search = "",
  page = 1,
  sortBy,
  sortOrder,
  relationshipManager = "",
  signupChannel,
}: {
  search?: string;
  page?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  relationshipManager?: string;
  signupChannel?: SignupChannel;
}) => {
  return useQuery({
    queryKey: [ADMIN_TEACHERS_QUERY_KEY, { search, page, sortBy, sortOrder, relationshipManager, signupChannel }],
    queryFn: () =>
      getAdminTeachersList({
        search,
        page,
        limit: 20,
        sortBy: sortBy as any,
        sortOrder,
        relationshipManager: relationshipManager || undefined,
        signupChannel,
      }),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnMount: true,
  });
};
