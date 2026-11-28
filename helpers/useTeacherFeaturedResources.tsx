import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postTeacherFeaturedResourcesSave } from "../endpoints/teacher/featured-resources/save_POST.schema";
import type { OutputType as TeacherProfile } from "../endpoints/teachers/profile_GET.schema";
import type { FeaturedResourceRef } from "./teacherFeaturedShared";

/** Saves the picks and writes them into the cached public profile, so the preview agrees at once. */
export const useSaveFeaturedResourcesMutation = (slug: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (items: FeaturedResourceRef[]) => postTeacherFeaturedResourcesSave({ items }),
    onSuccess: ({ featured }) => {
      if (!slug) return;
      queryClient.setQueryData<TeacherProfile>(["teacherProfile", slug], (current) =>
        current ? { ...current, featured } : current
      );
    },
  });
};