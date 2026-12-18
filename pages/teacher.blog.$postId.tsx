import React, { useRef, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import type { BlogPost } from "../endpoints/teacher/blog/post_GET.schema";
import {
  hasPostContent,
  MAX_POST_EXCERPT,
  MAX_POST_SLUG,
  MAX_POST_TITLE,
  STORE_FILE_FOLDER,
  STORE_POST_IMAGE_MAX_MB,
  storePostPath,
  toPostSlug,
} from "../helpers/storePosts";
import { useRemoveBlogPost, useSaveBlogPost, useTeacherBlog, useTeacherBlogPost } from "../helpers/useTeacherBlog";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { BlogCategoryPicker } from "../components/BlogCategoryPicker";
import { Button } from "../components/Button";
import { ConsoleConfirmDialog } from "../components/ConsoleConfirmDialog";
import { ImageUploader } from "../components/ImageUploader";
import { Input } from "../components/Input";
import { Skeleton } from "../components/Skeleton";
import { StorePageEditor } from "../components/StorePageEditor";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill } from "../components/TeacherStatusPill";
import { Textarea } from "../components/Textarea";
import styles from "./teacher.blog.$postId.module.css";

const LIST = "/teacher/blog";

type Draft = {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover: { url: string; key: string } | null;
  categoryIds: number[];
};

const draftOf = (post: BlogPost | null): Draft => ({
  title: post?.title ?? "",
  slug: post?.slug ?? "",
  excerpt: post?.excerpt ?? "",
  content: post?.content ?? "",
  cover: post?.coverUrl && post.coverKey ? { url: post.coverUrl, key: post.coverKey } : null,
  categoryIds: post?.categoryIds ?? [],
});

const EditPost = ({ site, post }: { site: BlogSite; post: BlogPost | null }) => {
  const navigate = useNavigate();
  const save = useSaveBlogPost();
  const remove = useRemoveBlogPost();
  const { data: blog, error: blogError } = useTeacherBlog();
  const [draft, setDraft] = useState(() => draftOf(post));
  const [initialContent] = useState(draft.content);
  const [slugTyped, setSlugTyped] = useState(false);
  const [seenAt, setSeenAt] = useState(post?.updatedAt ?? null);
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const latest = useRef(draft);
  latest.current = draft;

  const published = post?.published ?? false;
  const addressFixed = post?.publishedAt != null;
  const uploading = uploads > 0;
  const busy = save.isPending || remove.isPending || uploading;
  // The first save opens the post at its own address, which would drop anything typed meanwhile.
  const locked = !site.canChange || (!post && save.isPending);
  const untitled = !draft.title.trim();
  const guard = useUnsavedChangesGuard(dirty && !remove.isSuccess);

  const change = (part: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...part }));
    setDirty(true);
  };
  const setUploading = (on: boolean) => setUploads((count) => count + (on ? 1 : -1));
  const toggleCategory = (id: number, on: boolean) => {
    setDraft((current) => {
      const others = current.categoryIds.filter((other) => other !== id);
      return { ...current, categoryIds: on ? [...others, id] : others };
    });
    setDirty(true);
  };

  const submit = (publish: boolean) => {
    if (busy) return;
    const sent = draft;
    save.mutate(
      {
        id: post?.id ?? null,
        title: sent.title.trim(),
        slug: slugTyped ? sent.slug : "",
        excerpt: sent.excerpt.trim(),
        content: sent.content,
        coverKey: sent.cover?.key ?? null,
        published: publish,
        categoryIds: sent.categoryIds,
        updatedAt: seenAt,
      },
      {
        onSuccess: ({ post: saved }) => {
          setSeenAt(saved.updatedAt);
          setDirty(latest.current !== sent);
          setDraft((current) => (current === sent ? { ...current, slug: saved.slug } : current));
          toast.success(publish ? (published ? "Changes published." : "Post published.") : published ? "Post unpublished." : "Draft saved.");
          if (!post) navigate(`${LIST}/${saved.id}`, { replace: true });
        },
        onError: (error) => toast.error(error.message),
      }
    );
  };

  const removePost = () => {
    if (!post) return;
    remove.mutate(post.id, {
      onSuccess: () => {
        toast.success("Post deleted.");
        navigate(LIST);
      },
      onError: (error) => toast.error(error.message),
    });
  };

  const address = slugTyped || addressFixed ? toPostSlug(draft.slug) : toPostSlug(draft.title);

  return (
    <section className={styles.panel} aria-label="Blog post">
      <div className={styles.top}>
        <Button size="sm" variant="ghost" onClick={() => guard.leave(LIST)}>
          <ArrowLeft size={16} aria-hidden="true" /> Blog
        </Button>
        {post && <TeacherStatusPill status={published ? "live" : "draft"} label={published ? "Published" : "Draft"} />}
      </div>

      {!site.canChange && (
        <p className={styles.notice} role="status">
          {site.state === "suspended"
            ? "Your website is suspended, so this post cannot be changed."
            : "Your plan does not include a website right now. You can still unpublish or delete this post."}
        </p>
      )}

      <div className={styles.field}>
        <label className={styles.label} htmlFor="blog-title">
          Title
        </label>
        <Input
          id="blog-title"
          value={draft.title}
          maxLength={MAX_POST_TITLE}
          placeholder="How to prepare for SSC CGL in 90 days"
          disabled={locked}
          onChange={(event) => change({ title: event.target.value })}
        />
      </div>

      <div className={styles.field}>
        <span className={styles.label}>Cover image (optional)</span>
        {locked ? (
          draft.cover ? (
            <img src={draft.cover.url} alt="" className={styles.cover} />
          ) : (
            <p className={styles.hint}>No cover image.</p>
          )
        ) : (
          <div className={styles.cover}>
            <ImageUploader
              folder={STORE_FILE_FOLDER}
              maxSizeInMB={STORE_POST_IMAGE_MAX_MB}
              label="Add a cover image"
              actions="toolbar"
              currentImageUrl={draft.cover?.url}
              onUploadStart={() => setUploading(true)}
              onSuccess={({ url, fileId }) => {
                change({ cover: url ? { url, key: fileId } : null });
                if (url) setUploading(false);
              }}
              onError={() => setUploading(false)}
            />
          </div>
        )}
      </div>

      <div className={styles.field}>
        <span id="blog-text" className={styles.label}>
          Post
        </span>
        <StorePageEditor
          article
          initialContent={initialContent}
          labelledBy="blog-text"
          disabled={locked}
          onChange={(content) => change({ content })}
          onUploadingChange={setUploading}
        />
      </div>

      <div className={styles.field}>
        <span id="blog-categories" className={styles.label}>
          Categories (optional)
        </span>
        {blog ? (
          <BlogCategoryPicker
            categories={blog.categories}
            selected={draft.categoryIds}
            onToggle={toggleCategory}
            labelledBy="blog-categories"
            disabled={locked}
          />
        ) : blogError ? (
          <p className={styles.hint}>Your categories did not load. Reload the page to change them.</p>
        ) : (
          <Skeleton style={{ height: "2.5rem", width: "100%" }} />
        )}
        <p className={styles.hint}>Group your posts by topic. A post can be in more than one category.</p>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="blog-summary">
          Summary (optional)
        </label>
        <Textarea
          id="blog-summary"
          rows={2}
          value={draft.excerpt}
          maxLength={MAX_POST_EXCERPT}
          disabled={locked}
          aria-describedby="blog-summary-hint"
          onChange={(event) => change({ excerpt: event.target.value })}
        />
        <p id="blog-summary-hint" className={styles.hint}>
          Shown in your list of posts and in search results. Left blank, the start of the post is used.
        </p>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="blog-address">
          Web address
        </label>
        <Input
          id="blog-address"
          value={slugTyped || addressFixed ? draft.slug : address}
          maxLength={MAX_POST_SLUG}
          placeholder="ssc-cgl-90-day-plan"
          disabled={locked || addressFixed}
          aria-describedby="blog-address-hint"
          onChange={(event) => {
            setSlugTyped(true);
            change({ slug: event.target.value });
          }}
          onBlur={() => slugTyped && setDraft((current) => ({ ...current, slug: toPostSlug(current.slug) }))}
        />
        <p id="blog-address-hint" className={styles.hint}>
          {addressFixed
            ? "The address stays the same once a post has been published, so shared links keep working."
            : `Use English letters and numbers. The post opens at ${storePostPath(address || "post")} on your website, and the address is fixed once you publish.`}
        </p>
      </div>

      <div className={styles.actions}>
        {site.canChange && (
          <Button onClick={() => submit(true)} disabled={busy || untitled || !hasPostContent(draft.content) || (published && !dirty)}>
            {save.isPending ? "Saving..." : published ? "Publish changes" : "Publish"}
          </Button>
        )}
        {site.canChange && !published && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy || untitled || (post !== null && !dirty)}>
            Save draft
          </Button>
        )}
        {published && site.state !== "suspended" && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy || untitled}>
            Unpublish
          </Button>
        )}
        {post && published && site.url && (
          <Button asChild variant="ghost">
            <a href={`${site.url}${storePostPath(post.slug)}`} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open post
            </a>
          </Button>
        )}
        {post && site.state !== "suspended" && (
          <Button variant="ghost" onClick={() => setConfirmRemove(true)} disabled={busy}>
            Delete post
          </Button>
        )}
      </div>

      <ConsoleConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        tone="destructive"
        title="Delete this post?"
        description={`The post is deleted and cannot be brought back.${published ? " It also comes off your website." : ""}`}
        confirmLabel="Delete post"
        pendingLabel="Deleting..."
        cancelLabel="Keep post"
        isPending={remove.isPending}
        onConfirm={removePost}
      />
      {guard.dialog}
    </section>
  );
};

const TeacherBlogPostPage: React.FC = () => {
  const { postId = "" } = useParams<{ postId: string }>();
  const isNew = postId === "new";
  const id = /^[1-9]\d{0,8}$/.test(postId) ? Number(postId) : null;
  const blog = useTeacherBlog();
  const saved = useTeacherBlogPost(id);
  const site = isNew ? blog.data?.site : saved.data?.site;
  const error = isNew ? blog.error : id === null ? new Error("This post does not exist.") : saved.error;

  return (
    <>
      <Helmet>
        <title>{`${saved.data?.post.title ?? "New post"} - Blog - TeachApp - Testkart`}</title>
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title={isNew ? "New post" : "Edit post"} />
        {site && (isNew ? site.canChange : saved.data) ? (
          <EditPost key={postId} site={site} post={saved.data?.post ?? null} />
        ) : site || error ? (
          <section className={styles.panel} role="alert">
            <p className={styles.hint}>{error?.message ?? "You need a website on your plan before you can write a post."}</p>
            <div className={styles.actions}>
              <Button asChild size="sm" variant="outline">
                <Link to={LIST}>Back to Blog</Link>
              </Button>
            </div>
          </section>
        ) : (
          <div className={styles.panel} aria-busy="true">
            <Skeleton style={{ height: "2rem", width: "40%" }} />
            <Skeleton style={{ height: "24rem", width: "100%" }} />
          </div>
        )}
      </div>
    </>
  );
};

export default TeacherBlogPostPage;