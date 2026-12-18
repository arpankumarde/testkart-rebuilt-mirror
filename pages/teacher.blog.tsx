import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { ExternalLink, Globe, Newspaper, Plus, Tags } from "lucide-react";
import type { BlogCategory, BlogPostSummary, BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import { storePostPath } from "../helpers/storePosts";
import { useAuth } from "../helpers/useAuth";
import { useTeacherBlog } from "../helpers/useTeacherBlog";
import { BlogCategoriesDialog } from "../components/BlogCategoriesDialog";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { TeacherListEmpty } from "../components/TeacherListEmpty";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill } from "../components/TeacherStatusPill";
import styles from "./teacher.blog.module.css";

const formatDate = (value: Date) => value.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const NOTICES: Partial<Record<BlogSite["state"], string>> = {
  off: "Your website is switched off, so nobody can read these posts. Switch it on in Overview.",
  plan_ended: "Your plan does not include a website any more, so nobody can read these posts. They are kept, and you can still unpublish or delete them.",
  suspended: "Your website is suspended, so its posts cannot be read or changed. Contact support to sort it out.",
};

const NewPostButton = () => (
  <Button asChild>
    <Link to="/teacher/blog/new">
      <Plus size={16} aria-hidden="true" /> New post
    </Link>
  </Button>
);

const NoWebsite = ({ site, isOwner }: { site: BlogSite; isOwner: boolean }) => (
  <TeacherListEmpty
    icon={<Globe size={24} />}
    title={site.eligible ? "Create your website first" : "A blog on your own website"}
    description={
      site.eligible
        ? isOwner
          ? "Your blog posts are shown on your own website. Choose its name, then come back to write."
          : "Blog posts are shown on the academy's own website. Ask the account owner to create it in TeachApp."
        : "Write articles for your students and for search engines, shown on a website under your own name. The website is included with the Business plan."
    }
  >
    {isOwner && (
      <Button asChild>
        <Link to={site.eligible ? "/teacher/website" : "/teacher/subscription"}>{site.eligible ? "Create website" : "Explore Business plan"}</Link>
      </Button>
    )}
  </TeacherListEmpty>
);

const categoryNames = (post: BlogPostSummary, categories: BlogCategory[]) =>
  categories
    .filter((category) => post.categoryIds.includes(category.id))
    .map((category) => category.name)
    .join(", ");

const PostRow = ({ post, site, categories }: { post: BlogPostSummary; site: BlogSite; categories: BlogCategory[] }) => (
  <li className={styles.row}>
    {post.coverUrl ? (
      <img src={post.coverUrl} alt="" className={styles.cover} loading="lazy" />
    ) : (
      <span className={styles.cover} aria-hidden="true">
        <Newspaper size={20} />
      </span>
    )}
    <div className={styles.text}>
      <Link to={`/teacher/blog/${post.id}`} className={styles.title}>
        {post.title}
      </Link>
      <div className={styles.meta}>
        <TeacherStatusPill status={post.published ? "live" : "draft"} label={post.published ? "Published" : "Draft"} />
        <span>
          {post.published && post.publishedAt ? `Published ${formatDate(post.publishedAt)}` : `Last changed ${formatDate(post.updatedAt)}`}
        </span>
        {post.categoryIds.length > 0 && <span className={styles.categories}>{categoryNames(post, categories)}</span>}
      </div>
    </div>
    <div className={styles.actions}>
      {post.published && site.url && (
        <Button asChild size="sm" variant="ghost">
          <a href={`${site.url}${storePostPath(post.slug)}`} target="_blank" rel="noreferrer" aria-label={`Open ${post.title}`}>
            <ExternalLink size={14} aria-hidden="true" /> Open
          </a>
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <Link to={`/teacher/blog/${post.id}`} aria-label={`Edit ${post.title}`}>
          Edit
        </Link>
      </Button>
    </div>
  </li>
);

const TeacherBlogPage: React.FC = () => {
  const { authState } = useAuth();
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole !== "manager";
  const { data, error, refetch, isFetching } = useTeacherBlog();
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const notice = data && NOTICES[data.site.state];

  return (
    <>
      <Helmet>
        <title>Blog - TeachApp - Testkart</title>
        <meta name="description" content="Write blog posts for your own website." />
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title="Blog" description="Posts appear under your academy's name on your own website only, not on Testkart.">
          {data && data.site.canChange && (
            <Button variant="outline" onClick={() => setCategoriesOpen(true)}>
              <Tags size={16} aria-hidden="true" /> Categories
            </Button>
          )}
          {data && data.site.canChange && data.posts.length > 0 && <NewPostButton />}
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
                <ul className={styles.list}>
                  {data.posts.map((post) => (
                    <PostRow key={post.id} post={post} site={data.site} categories={data.categories} />
                  ))}
                </ul>
              ) : (
                <TeacherListEmpty
                  icon={<Newspaper size={24} />}
                  title="No blog posts yet"
                  description="Exam tips, study plans or news. Your first published post adds a Blog link to your website's menu."
                >
                  {data.site.canChange && <NewPostButton />}
                </TeacherListEmpty>
              )}
              <BlogCategoriesDialog open={categoriesOpen} onOpenChange={setCategoriesOpen} categories={data.categories} posts={data.posts} />
            </>
          )
        ) : error ? (
          <TeacherListEmpty tone="error" title="Your blog posts did not load" description={error.message}>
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

export default TeacherBlogPage;