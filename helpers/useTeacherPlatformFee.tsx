import { useQuery } from "@tanstack/react-query";
import { getTeacherPlatformFeeRate } from "../endpoints/teacher/platform-fee_GET.schema";

/** The platform fee percentage the signed-in teacher's sales are charged right now. */
export const useTeacherPlatformFeeQuery = () => {
  return useQuery({
    queryKey: ["teacher", "platform-fee"] as const,
    queryFn: ({ signal }) => getTeacherPlatformFeeRate({ signal }),
    staleTime: 0,
  });
};
