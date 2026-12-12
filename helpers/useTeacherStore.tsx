import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTeacherStore, type TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { getTeacherStoreCheckName } from "../endpoints/teacher/store/check-name_GET.schema";
import { postTeacherStoreCreate } from "../endpoints/teacher/store/create_POST.schema";
import { postTeacherStoreRename } from "../endpoints/teacher/store/rename_POST.schema";
import { postTeacherStoreSubdomain } from "../endpoints/teacher/store/subdomain_POST.schema";
import { postTeacherStoreDomainConnect } from "../endpoints/teacher/store/domain/connect_POST.schema";
import { postTeacherStoreDomainCheck } from "../endpoints/teacher/store/domain/check_POST.schema";
import { postTeacherStoreDomainRemove } from "../endpoints/teacher/store/domain/remove_POST.schema";
import { storeNameProblem } from "./storeRules";

const TEACHER_STORE_QUERY_KEY = ["teacher", "store"] as const;

/** Refetches on mount, so the page always opens on the latest state. */
export const useTeacherStore = (enabled = true) =>
  useQuery({
    queryKey: TEACHER_STORE_QUERY_KEY,
    queryFn: () => getTeacherStore(),
    enabled,
    staleTime: 30 * 1000,
    refetchOnMount: true,
  });

/** For the sidebar: one fetch per session, shared with the page. */
export const useTeacherStorePeek = (enabled: boolean) =>
  useQuery({
    queryKey: TEACHER_STORE_QUERY_KEY,
    queryFn: () => getTeacherStore(),
    enabled,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

/** Whether a well-formed name is free. Pass a debounced name. */
export const useStoreNameCheck = (name: string, enabled: boolean) =>
  useQuery({
    queryKey: ["teacher", "store-name", name],
    queryFn: () => getTeacherStoreCheckName({ name }),
    enabled: enabled && storeNameProblem(name) === null,
    staleTime: 10 * 1000,
    refetchOnMount: true,
  });

/* Every change answers with the new state. A refused one usually means the page is out of date, so it is read again. */
function useStoreMutation<Input>(mutationFn: (input: Input) => Promise<TeacherStoreOverview>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (overview) => queryClient.setQueryData(TEACHER_STORE_QUERY_KEY, overview),
    onError: () => void queryClient.invalidateQueries({ queryKey: TEACHER_STORE_QUERY_KEY }),
  });
}

export const useCreateStore = () => useStoreMutation((name: string) => postTeacherStoreCreate({ name }));
export const useRenameStore = () => useStoreMutation((name: string) => postTeacherStoreRename({ name }));
export const useSetStoreSubdomain = () => useStoreMutation((enabled: boolean) => postTeacherStoreSubdomain({ enabled }));
export const useConnectStoreDomain = () => useStoreMutation((domain: string) => postTeacherStoreDomainConnect({ domain }));
export const useCheckStoreDomain = () => useStoreMutation((_: void) => postTeacherStoreDomainCheck({}));
export const useRemoveStoreDomain = () => useStoreMutation((_: void) => postTeacherStoreDomainRemove({}));
