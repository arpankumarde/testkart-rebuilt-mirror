import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink, Globe, LayoutTemplate, Newspaper, Plus, Search, Shapes } from "lucide-react";
import type { BlogPostRow, BlogSite, OutputType as PostsData } from "../endpoints/teacher/blog/list_GET.schema";
import { POST_SORTS, readPostListView, viewPosts, type PostListView } from "../helpers/postListView";
import { allPostTypes, firstPostType, postStatus, storePostPath, type PostStatus, type StorePostType } from "../helpers/storePosts";
import { useAuth } from "../helpers/useAuth";
import { useTeacherBlog } from "../helpers/useTeacherBlog";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { PostTypesDialog } from "../components/PostTypesDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { Skeleton } from "../components/Skeleton";
import { TeacherListEmpty } from "../components/TeacherListEmpty";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill, type TeacherItemStatus } from "../components/TeacherStatusPill";
import styles from "./teacher.website.posts.module.css";

const POSTS = "/teacher/website/posts";

const formatDate = (value: Date) => value.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const formatTime = (value: Date) =>
  value.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

const NOTICES: Partial<Record<BlogSite["state"], string>> = {
  off: "Your website is switched off, so nobody can read these posts. Switch it on in Overview.",
  plan_ended: "Your plan does not include a website any more, so nobody can read these posts. They are kept, and you can still unpublish or delete them.",
  suspended: "Your website is suspended, so its posts cannot be read or changed. Contact support to sort it out.",
};

const TABS: { status: PostListView["status"]; label: string }[] = [
  { status: "all", label: "All posts" },
  { status: "published", label: "Published" },
  { status: "draft", label: "Drafts" },
  { status: "scheduled", label: "Scheduled" },
];

const PILLS: Record<PostStatus, { status: TeacherItemStatus; label: string }> = {
  published: { status: "live", label: "Published" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  draft: { status: "draft", label: "Draft" },
};

const NewPostButton = () => (
  <Button asChild>
    <Link to={`${POSTS}/new`}>
      <Plus size={16} aria-hidden="true" /> Create new post
    </Link>
  </Button>
);

const NoWebsite = ({ site, isOwner }: { site: BlogSite; isOwner: boolean }) => (
  <TeacherListEmpty
    icon={<Globe size={24} />}
    title={site.eligible ? "Create your website first" : "Posts on your own website"}
    description={
      site.eligible
        ? isOwner
          ? "Your posts are shown on your own website. Choose its name, then come back to write."
          : "Posts are shown on the academy's own website. Ask the account owner to create it in TeachApp."
        : "Write blogs, exam news and articles for your students and for search engines, shown on a website under your own name. The website is included with the Business plan."
    }
  >
    {isOwner && (
      <Button asChild>
        <Link to={site.eligible ? "/teacher/website" : "/teacher/subscription"}>{site.eligible ? "Create website" : "Explore Business plan"}</Link>
      </Button>
    )}
  </TeacherListEmpty>
);

const dateLine = (post: BlogPostRow) => {
  if (post.published && post.publishedAt) return `Published ${formatDate(post.publishedAt)}`;
  if (post.publishAt) return `Goes live ${formatTime(post.publishAt)}`;
  return `Last changed ${formatDate(post.updatedAt)}`;
};

const PostRow = ({ post, site, typeName }: { post: BlogPostRow; site: BlogSite; typeName: string }) => (
  <li className={styles.row}>
    {post.coverUrl ? (
      <img src={post.coverUrl} alt="" className={styles.cover} loading="lazy" />
    ) : (
      <span className={styles.cover} aria-hidden="true">
        <Newspaper size={20} />
      </span>
    )}
    <div className={styles.text}>
      <Link to={`${POSTS}/${post.id}`} className={styles.title}>
        {post.title}
      </Link>
      {post.summary && <p className={styles.summary}>{post.summary}</p>}
      <div className={styles.meta}>
        <TeacherStatusPill {...PILLS[postStatus(post)]} />
        <span className={styles.type}>{typeName}</span>
        <span>{dateLine(post)}</span>
      </div>
    </div>
    <div className={styles.actions}>
      {post.published && site.url && (
        <Button asChild size="sm" variant="ghost">
          <a href={`${site.url}${storePostPath(post.slug, post.type)}`} target="_blank" rel="noreferrer" aria-label={`Open ${post.title}`}>
            <ExternalLink size={14} aria-hidden="true" /> Open
          </a>
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <Link to={`${POSTS}/${post.id}`} aria-label={`Edit ${post.title}`}>
          Edit
        </Link>
      </Button>
    </div>
  </li>
);

const PostList = ({ data, types }: { data: PostsData; types: StorePostType[] }) => {
  const [params, setParams] = useSearchParams();
  const asked = readPostListView(params);
  // The type in the address may have been deleted or given another slug.
  const view = types.some((type) => type.slug === asked.type) ? asked : { ...asked, type: "all" };
  const typeName = (slug: string) => types.find((type) => type.slug === slug)?.name ?? "Post";
  const { shown, counts } = viewPosts(data.posts, view);

  const change = (key: "status" | "type" | "q" | "sort", value: string, usual: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === usual) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true }
    );

  return (
    <>
      <div className={styles.filters}>
        <div className={styles.tabs} role="group" aria-label="Status">
          {TABS.map(({ status, label }) => (
            <button
              key={status}
              type="button"
              className={styles.tab}
              aria-pressed={view.status === status}
              onClick={() => change("status", status, "all")}
            >
              {label} <span className={styles.count}>{counts[status]}</span>
            </button>
          ))}
        </div>
        <div className={styles.tools}>
          <div className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <Input
              type="search"
              value={view.search}
              placeholder="Search posts"
              aria-label="Search posts"
              onChange={(event) => change("q", event.target.value, "")}
            />
          </div>
          <Select value={view.type} onValueChange={(type) => change("type", type, "all")}>
            <SelectTrigger className={styles.select} aria-label="Content type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {types.map((type) => (
                <SelectItem key={type.slug} value={type.slug}>
                  {type.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={view.sort} onValueChange={(sort) => change("sort", sort, "newest")}>
            <SelectTrigger className={styles.select} aria-label="Sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(POST_SORTS).map(([sort, label]) => (
                <SelectItem key={sort} value={sort}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {shown.length > 0 ? (
        <ul className={styles.list}>
          {shown.map((post) => (
            <PostRow key={post.id} post={post} site={data.site} typeName={typeName(post.type)} />
          ))}
        </ul>
      ) : (
        <TeacherListEmpty icon={<Search size={24} />} title="No posts match" description="Try another status, type or search.">
          <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
            Show all posts
          </Button>
        </TeacherListEmpty>
      )}
    </>
  );
};

const TeacherWebsitePostsPage: React.FC = () => {
  const { authState } = useAuth();
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole !== "manager";
  const { data, error, refetch, isFetching } = useTeacherBlog();
  const [typesOpen, setTypesOpen] = useState(false);
  const notice = data && NOTICES[data.site.state];
  const types = data ? allPostTypes(data.ownTypes, data.posts.map((post) => post.type)) : [];
  const firstType = firstPostType(data?.ownTypes ?? []);

  return (
    <>
      <Helmet>
        <title>Posts - TeachApp - Testkart</title>
        <meta name="description" content="Write blogs, exam news and articles for your own website." />
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title="Posts" description="Blogs, exam news, articles and updates, shown under your academy's name on your own website only.">
          {data && data.site.canChange && (
            <>
              {isOwner && (
                <Button asChild variant="outline">
                  <Link to={`${POSTS}/layout`}>
                    <LayoutTemplate size={16} aria-hidden="true" /> Layout
                  </Link>
                </Button>
              )}
              <Button variant="outline" onClick={() => setTypesOpen(true)}>
                <Shapes size={16} aria-hidden="true" /> Content types
              </Button>
              {data.posts.length > 0 && <NewPostButton />}
            </>
          )}
        </TeacherPageHeader>

        {data ? (
          data.site.state === "none" ? (
            <NoWebsite site={data.site} isOwner={isOwner} />
          ) : (
            <>
              {notice && (
                <p className={styles.notice} role="status">
                  {notice}
                </p>
              )}
              {data.posts.length > 0 ? (
                <PostList data={data} types={types} />
              ) : (
                <TeacherListEmpty
                  icon={<Newspaper size={24} />}
                  title="No posts yet"
                  description="Start with a blog: exam tips, study plans or news. Once it is published, Blog appears in your website's menu."
                >
                  {data.site.canChange && (
                    <>
                      <Button asChild>
                        <Link to={`${POSTS}/new?type=${firstType}`}>
                          <Plus size={16} aria-hidden="true" /> Create blog
                        </Link>
                      </Button>
                      {types.some((type) => type.slug !== firstType) && (
                        <Button asChild variant="outline">
                          <Link to={`${POSTS}/new`}>Choose another type</Link>
                        </Button>
                      )}
                    </>
                  )}
                </TeacherListEmpty>
              )}
              <PostTypesDialog open={typesOpen} onOpenChange={setTypesOpen} types={types} posts={data.posts} />
            </>
          )
        ) : error ? (
          <TeacherListEmpty tone="error" title="Your posts did not load" description={error.message}>
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              Try again
            </Button>
          </TeacherListEmpty>
        ) : (
          <div className={styles.list} aria-busy="true">
            {[0, 1, 2].map((row) => (
              <div key={row} className={styles.row}>
                <Skeleton style={{ height: "3.5rem", width: "100%" }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default TeacherWebsitePostsPage;