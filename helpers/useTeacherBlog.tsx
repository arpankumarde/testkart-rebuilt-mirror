import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getTeacherBlogList } from "../endpoints/teacher/blog/list_GET.schema";
import { getTeacherBlogPost } from "../endpoints/teacher/blog/post_GET.schema";
import { postTeacherBlogRemove } from "../endpoints/teacher/blog/remove_POST.schema";
import { postTeacherBlogRemoveCategory } from "../endpoints/teacher/blog/remove-category_POST.schema";
import { postTeacherBlogSave, type InputType as SavePostInput } from "../endpoints/teacher/blog/save_POST.schema";
import { postTeacherBlogSaveCategory, type InputType as SaveCategoryInput } from "../endpoints/teacher/blog/save-category_POST.schema";

const LIST_KEY = ["teacher", "blog", "list"] as const;
const postKey = (id: number) => ["teacher", "blog", "post", id] as const;

export const useTeacherBlog = () =>
  useQuery({
    queryKey: LIST_KEY,
    queryFn: () => getTeacherBlogList(),
    staleTime: 30 * 1000,
    refetchOnMount: true,
  });

/** One post for the editor. Read afresh each time the editor opens and never under the teacher's typing. */
export const useTeacherBlogPost = (id: number | null) =>
  useQuery({
    queryKey: postKey(id ?? 0),
    queryFn: () => getTeacherBlogPost({ id: id! }),
    enabled: id !== null,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

export const useSaveBlogPost = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SavePostInput) => postTeacherBlogSave(input),
    onSuccess: (output) => {
      queryClient.setQueryData(postKey(output.post.id), output);
      void queryClient.invalidateQueries({ queryKey: LIST_KEY });
    },
  });
};

export const useRemoveBlogPost = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => postTeacherBlogRemove({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
};

/** Adds or renames a category. Settles once the list of categories is up to date. */
export const useSaveBlogCategory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveCategoryInput) => postTeacherBlogSaveCategory(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
};

export const useRemoveBlogCategory = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => postTeacherBlogRemoveCategory({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
};