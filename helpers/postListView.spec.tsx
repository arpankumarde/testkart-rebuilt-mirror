import type { BlogPostRow } from "../endpoints/teacher/blog/list_GET.schema";
import { readPostListView, viewPosts } from "./postListView";

const post = (id: number, part: Partial<BlogPostRow>): BlogPostRow => ({
  id,
  title: `Post ${id}`,
  slug: `post-${id}`,
  type: "blog",
  published: true,
  publishedAt: new Date(2026, 0, id),
  publishAt: null,
  updatedAt: new Date(2026, 5, 30 - id),
  coverUrl: null,
  coverAlt: "",
  tags: [],
  summary: "",
  ...part,
});

const posts = [
  post(1, { title: "Zebra", tags: ["Maths"] }),
  post(2, { title: "Apple", type: "exam-news", tags: ["Railway"] }),
  post(3, { published: false, publishedAt: null, publishAt: new Date(2027, 0, 1) }),
  post(4, { published: false, publishedAt: null }),
];
const view = (query: string) => viewPosts(posts, readPostListView(new URLSearchParams(query)));
const ids = (query: string) => view(query).shown.map((one) => one.id);

describe("viewPosts", () => {
  it("filters by status, type and words in the title and tags", () => {
    expect(ids("status=scheduled")).toEqual([3]);
    expect(ids("status=draft")).toEqual([4]);
    expect(ids("type=exam-news")).toEqual([2]);
    expect(ids("q=maths")).toEqual([1]);
    expect(ids("q=railway apple")).toEqual([2]);
  });

  it("counts every status under the same type and search", () => {
    expect(view("status=draft&type=blog").counts).toEqual({ all: 3, published: 1, scheduled: 1, draft: 1 });
  });

  it("sorts, and ignores values it does not know", () => {
    expect(ids("status=published&sort=title")).toEqual([2, 1]);
    expect(ids("status=published&sort=oldest")).toEqual([1, 2]);
    expect(ids("status=published&sort=constructor")).toEqual([2, 1]);
    expect(ids("status=nonsense").length).toBe(4);
  });
});