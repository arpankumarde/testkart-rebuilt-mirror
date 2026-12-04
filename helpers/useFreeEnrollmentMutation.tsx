import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { postTestsEnrollFree, type InputType } from "../endpoints/tests/enroll-free_POST.schema";
import { CART_QUERY_KEY } from "./useCartQuery";
import { ENROLLED_TESTS_QUERY_KEY } from "./useEnrolledTestsQuery";
import { parseErrorMessage } from "./parseErrorMessage";

// endpoints/tests/enroll-free answers this (400) when the student already has the test; the mobile app relies on it.
const ALREADY_ENROLLED_ERROR = "You are already enrolled in this mock test.";

/**
 * A React Query mutation hook for enrolling the current user in a free mock test.
 * It handles the API call and provides user feedback via toast notifications.
 *
 * @returns A mutation object from React Query, including `mutate`, `mutateAsync`, and `isPending`.
 *
 * @example
 * const enrollMutation = useFreeEnrollmentMutation();
 *
 * const handleEnroll = (testId: number) => {
 *   enrollMutation.mutate({ mockTestId: testId });
 * };
 */
export const useFreeEnrollmentMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    // The server-rendered test page always says "not enrolled", so an enrolled student can still press Enroll.
    // They already have the test, so callers carry on as after an enrolment (to the dashboard) instead of erroring.
    mutationFn: (input: InputType) =>
      postTestsEnrollFree(input).catch((error: unknown) => {
        if (error instanceof Error && error.message === ALREADY_ENROLLED_ERROR) return { message: error.message };
        throw error;
      }),
    onSuccess: (data) => {
      toast.success(data.message || "Successfully enrolled in the test!");
      queryClient.invalidateQueries({ queryKey: ["student", "enrolled-tests"] });
      // refetchOnMount is off app-wide: without "all" the dashboard the callers open next keeps a cached list without this test.
      queryClient.invalidateQueries({ queryKey: ENROLLED_TESTS_QUERY_KEY, refetchType: "all" });
      // useTestDetailsQuery's key, so the test page shows the enrolled state when the student comes back to it.
      queryClient.invalidateQueries({ queryKey: ["tests", "details"] });
      queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
    onError: (error) => {
      const errorMessage = parseErrorMessage(error);
      toast.error(errorMessage);
      console.error("Free enrollment mutation failed:", error);
    },
  });
};