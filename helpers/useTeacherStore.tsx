import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTeacherStore, type TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { getTeacherStoreCheckName } from "../endpoints/teacher/store/check-name_GET.schema";
import { postTeacherStoreCreate } from "../endpoints/teacher/store/create_POST.schema";
import { postTeacherStoreRename } from "../endpoints/teacher/store/rename_POST.schema";
import { postTeacherStoreSubdomain } from "../endpoints/teacher/store/subdomain_POST.schema";
import { postTeacherStoreDomainConnect } from "../endpoints/teacher/store/domain/connect_POST.schema";
import { postTeacherStoreDomainCheck } from "../endpoints/teacher/store/domain/check_POST.schema";
import { postTeacherStoreDomainRemove } from "../endpoints/teacher/store/domain/remove_POST.schema";
import { getTeacherStoreInfo, type StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { getTeacherStoreAppearance } from "../endpoints/teacher/store/appearance_GET.schema";
import { postTeacherStoreAppearance } from "../endpoints/teacher/store/appearance_POST.schema";
import { postTeacherStoreContact } from "../endpoints/teacher/store/contact_POST.schema";
import { postTeacherStorePageRemove } from "../endpoints/teacher/store/page/remove_POST.schema";
import { postTeacherStorePageSave, type InputType as SavePageInput } from "../endpoints/teacher/store/page/save_POST.schema";
import { postTeacherStoreTheme } from "../endpoints/teacher/store/theme_POST.schema";
import { postTeacherStoreTracking } from "../endpoints/teacher/store/tracking_POST.schema";
import type { StoreContact } from "./storePages";
import { storeNameProblem } from "./storeRules";
import type { AppearanceInput } from "./storeAppearance";
import type { StoreTheme } from "./storeTheme";
import type { StoreTracking } from "./storeTracking";
import { useAuth } from "./useAuth";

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

/**
 * The host links copied in the teacher console open on: the teacher's own website while it is live, or
 * null for Testkart. Team managers get null, as only the account owner may read the website.
 */
export const useTeacherSiteHost = (): string | null => {
  const { authState } = useAuth();
  const isOwner =
    authState.type === "authenticated" && authState.user.role === "teacher" && authState.user.teacherRole !== "manager";
  const { data } = useQuery({
    queryKey: TEACHER_STORE_QUERY_KEY,
    queryFn: () => getTeacherStore(),
    enabled: isOwner,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return isOwner && data?.store?.state === "live" ? data.store.host : null;
};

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

const STORE_INFO_QUERY_KEY = ["teacher", "store-info"] as const;

/** Theme, contact details, tracking and legal pages. A refetch must not replace what the teacher is typing, so forms copy it once. */
export const useStoreInfo = (enabled = true) =>
  useQuery({
    queryKey: STORE_INFO_QUERY_KEY,
    queryFn: () => getTeacherStoreInfo(),
    enabled,
    staleTime: 30 * 1000,
    refetchOnMount: true,
  });

function useStoreInfoMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>, infoOf: (output: Output) => StoreInfo) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (output) => queryClient.setQueryData(STORE_INFO_QUERY_KEY, infoOf(output)),
    onError: () => void queryClient.invalidateQueries({ queryKey: STORE_INFO_QUERY_KEY }),
  });
}

export const useSaveStoreTheme = () =>
  useStoreInfoMutation((theme: StoreTheme) => postTeacherStoreTheme({ theme }), (info) => info);
export const useSaveStoreContact = () =>
  useStoreInfoMutation((contact: StoreContact) => postTeacherStoreContact(contact), (info) => info);
export const useSaveStoreTracking = () =>
  useStoreInfoMutation((tracking: StoreTracking) => postTeacherStoreTracking(tracking), (info) => info);
export const useSaveStorePage = () =>
  useStoreInfoMutation((input: SavePageInput) => postTeacherStorePageSave(input), (output) => output.info);
export const useRemoveStorePage = () =>
  useStoreInfoMutation((kind: string) => postTeacherStorePageRemove({ kind }), (info) => info);

const STORE_APPEARANCE_QUERY_KEY = ["teacher", "store-appearance"] as const;

/** Post layout, menu and footer, with what the website has to link to. Forms copy it once, like the details above. */
export const useStoreAppearance = () =>
  useQuery({
    queryKey: STORE_APPEARANCE_QUERY_KEY,
    queryFn: () => getTeacherStoreAppearance(),
    staleTime: 0,
    refetchOnMount: "always",
  });

export const useSaveStoreAppearance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AppearanceInput) => postTeacherStoreAppearance(input),
    onSuccess: (info) => queryClient.setQueryData(STORE_APPEARANCE_QUERY_KEY, info),
  });
};
