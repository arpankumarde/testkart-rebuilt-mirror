import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTeacherEvent } from "../endpoints/teacher/events/event_GET.schema";
import { getTeacherEventsList } from "../endpoints/teacher/events/list_GET.schema";
import { getTeacherEventRegistrations } from "../endpoints/teacher/events/registrations_GET.schema";
import { postTeacherEventRemove } from "../endpoints/teacher/events/remove_POST.schema";
import { postTeacherEventSave, type InputType as SaveEventInput } from "../endpoints/teacher/events/save_POST.schema";

const LIST_KEY = ["teacher", "events", "list"] as const;
const eventKey = (id: string) => ["teacher", "events", "event", id] as const;
const registrationsKey = (id: string) => ["teacher", "events", "registrations", id] as const;

export const useTeacherEvents = () =>
  useQuery({
    queryKey: LIST_KEY,
    queryFn: () => getTeacherEventsList(),
    staleTime: 30 * 1000,
    refetchOnMount: true,
  });

/** One event for the form. Read afresh each time the form opens and never under the teacher's typing. */
export const useTeacherEvent = (id: string | null) =>
  useQuery({
    queryKey: eventKey(id ?? ""),
    queryFn: () => getTeacherEvent({ id: id! }),
    enabled: id !== null,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

export const useTeacherEventRegistrations = (id: string | null) =>
  useQuery({
    queryKey: registrationsKey(id ?? ""),
    queryFn: () => getTeacherEventRegistrations({ id: id! }),
    enabled: id !== null,
    staleTime: 0,
    retry: false,
  });

export const useSaveEvent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveEventInput) => postTeacherEventSave(input),
    onSuccess: (output) => {
      queryClient.setQueryData(eventKey(output.event.id), output);
      void queryClient.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
};

export const useRemoveEvent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => postTeacherEventRemove({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
};