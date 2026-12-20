import type { BlogPostRow } from "../endpoints/teacher/blog/list_GET.schema";
import { postStatus, type PostStatus } from "./storePosts";

/* What the Posts page shows. Kept in its address, so coming back from the editor keeps the view. */

export const POST_SORTS = { newest: "Newest first", oldest: "Oldest first", updated: "Last changed", title: "Title, A to Z" } as const;
export type PostSort = keyof typeof POST_SORTS;

export type PostListView = { status: PostStatus | "all"; type: string; search: string; sort: PostSort };

export function readPostListView(params: URLSearchParams): PostListView {
  const status = params.get("status");
  const sort = params.get("sort");
  return {
    status: status === "published" || status === "draft" || status === "scheduled" ? status : "all",
    type: params.get("type") ?? "all",
    search: params.get("q") ?? "",
    sort: sort && Object.hasOwn(POST_SORTS, sort) ? (sort as PostSort) : "newest",
  };
}

const postDate = (post: BlogPostRow) => (post.published ? post.publishedAt : post.publishAt) ?? post.updatedAt;

const matchesFilters = (post: BlogPostRow, { type, search }: PostListView) => {
  if (type !== "all" && post.type !== type) return false;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [post.title, post.summary, ...post.tags].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
};

/** The posts to show, and how many each status tab holds under the same type and search. */
export function viewPosts(posts: BlogPostRow[], view: PostListView) {
  const found = posts.filter((post) => matchesFilters(post, view));
  const counts: Record<PostListView["status"], number> = { all: found.length, published: 0, scheduled: 0, draft: 0 };
  for (const post of found) counts[postStatus(post)] += 1;
  const shown = found.filter((post) => view.status === "all" || postStatus(post) === view.status);
  shown.sort((a, b) => {
    if (view.sort === "title") return a.title.localeCompare(b.title);
    if (view.sort === "updated") return b.updatedAt.getTime() - a.updatedAt.getTime();
    const newer = postDate(b).getTime() - postDate(a).getTime();
    return view.sort === "oldest" ? -newer : newer;
  });
  return { shown, counts };
}