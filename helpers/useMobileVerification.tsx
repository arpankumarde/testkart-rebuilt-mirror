import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseErrorMessage } from "./parseErrorMessage";
import {
  postSendOtp,
  InputType as SendOtpInput,
} from "../endpoints/auth/send_otp_POST.schema";
import {
  postVerifyOtp,
  InputType as VerifyOtpInput,
} from "../endpoints/auth/verify_otp_POST.schema";
import { AUTH_QUERY_KEY } from "./useAuth";
import type { User } from "./User";

type SessionData = { user: User; impersonatorAdminId?: number };

export const useSendOtpMutation = () => {
  return useMutation({
    mutationFn: (data: SendOtpInput) => postSendOtp(data),
    onSuccess: (data) => {
      toast.success(data.message);
    },
    onError: (error) => {
      if (error instanceof Error) {
        toast.error(parseErrorMessage(error));
      } else {
        toast.error("An unknown error occurred while sending OTP.");
      }
      console.error("Send OTP error:", error);
    },
  });
};

export const useVerifyOtpMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: VerifyOtpInput) => postVerifyOtp(data),
    onSuccess: (data, variables) => {
      toast.success(data.message);
      // Callers navigate straight after this, so the cached session takes the verified
      // number now; screens that read it on mount (teacher onboarding) would otherwise
      // see the old session and ask for the number again. The refetch then fills the rest.
      const mobileNumber = variables.mobileNumber.replace(/\D/g, "").slice(-10);
      queryClient.setQueryData<SessionData | null>(AUTH_QUERY_KEY, (current) =>
        current ? { ...current, user: { ...current.user, mobileNumber, mobileVerified: true } } : current
      );
      queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
    },
    onError: (error) => {
      if (error instanceof Error) {
        toast.error(parseErrorMessage(error));
      } else {
        toast.error("An unknown error occurred during OTP verification.");
      }
      console.error("Verify OTP error:", error);
    },
  });
};