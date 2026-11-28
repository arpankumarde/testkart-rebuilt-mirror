import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { postWhatsappNumber } from "../endpoints/account/whatsapp-number_POST.schema";
import { AUTH_QUERY_KEY } from "./useAuth";
import type { User } from "./User";

type SessionData = { user: User; impersonatorAdminId?: number };

export const useSaveWhatsappNumber = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (whatsappNumber: string | null) => postWhatsappNumber({ whatsappNumber }),
    onSuccess: (data) => {
      queryClient.setQueryData<SessionData | null>(AUTH_QUERY_KEY, (current) =>
        current ? { ...current, user: { ...current.user, whatsappNumber: data.whatsappNumber } } : current
      );
      toast.success(data.whatsappNumber ? "WhatsApp number saved." : "WhatsApp will use your mobile number.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save your WhatsApp number.");
    },
  });
};