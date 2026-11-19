import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCommunicationPreferences, type OutputType } from "../endpoints/account/communication-preferences_GET.schema";
import {
  postCommunicationPreferences,
  type InputType as CommunicationPreferencesInput,
} from "../endpoints/account/communication-preferences_POST.schema";

export const COMMUNICATION_PREFERENCES_QUERY_KEY = ["account", "communication-preferences"] as const;

export const useCommunicationPreferencesQuery = (options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: COMMUNICATION_PREFERENCES_QUERY_KEY,
    queryFn: () => getCommunicationPreferences(),
    enabled: options?.enabled ?? true,
  });

/**
 * Each switch saves on its own. The POST answers with the whole new state, so a
 * second switch flipped while the first is in flight cannot leave the card
 * showing a stale value for the other two.
 */
export const useSaveCommunicationPreferenceMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CommunicationPreferencesInput) => postCommunicationPreferences(body),
    onSuccess: (data: OutputType) => {
      queryClient.setQueryData(COMMUNICATION_PREFERENCES_QUERY_KEY, data);
    },
  });
};
