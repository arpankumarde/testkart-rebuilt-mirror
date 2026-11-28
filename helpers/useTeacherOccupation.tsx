import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postTeacherOccupation } from "../endpoints/teacher/profile/occupation_POST.schema";
import { AUTH_QUERY_KEY } from "./useAuth";
import type { User } from "./User";

type SessionData = { user: User; impersonatorAdminId?: number };

/** Saves the owner's occupation and writes it into the session, which unlocks the console. */
export const useSaveOccupationMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (currentOccupation: string) => postTeacherOccupation({ currentOccupation }),
    onSuccess: ({ currentOccupation }) => {
      queryClient.setQueryData<SessionData | null>(AUTH_QUERY_KEY, (current) =>
        current ? { ...current, user: { ...current.user, currentOccupation } } : current
      );
    },
  });
};
