import React, { useRef, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, Circle, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { BlogSite, OutputType as PostsData } from "../endpoints/teacher/blog/list_GET.schema";
import type { BlogPost } from "../endpoints/teacher/blog/post_GET.schema";
import {
  allPostTypes,
  DEFAULT_POST_TYPE,
  firstPostType,
  hasPostContent,
  MAX_POST_COVER_ALT,
  MAX_POST_EXCERPT,
  MAX_POST_SEO_DESCRIPTION,
  MAX_POST_SEO_TITLE,
  MAX_POST_SLUG,
  MAX_POST_TITLE,
  postStatus,
  storePostPath,
  toPostSlug,
  type PostStatus,
} from "../helpers/storePosts";
import { useRemoveBlogPost, useSaveBlogPost, useTeacherBlog, useTeacherBlogPost } from "../helpers/useTeacherBlog";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { Button } from "../components/Button";
import { ConsoleConfirmDialog } from "../components/ConsoleConfirmDialog";
import { Input } from "../components/Input";
import { PostCoverField, type PostCover } from "../components/PostCoverField";
import { PostTagsField } from "../components/PostTagsField";
import { PostTypeChooser } from "../components/PostTypeChooser";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { Skeleton } from "../components/Skeleton";
import { StorePageEditor } from "../components/StorePageEditor";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/Tabs";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill, type TeacherItemStatus } from "../components/TeacherStatusPill";
import { Textarea } from "../components/Textarea";
import styles from "./teacher.website.posts.$postId.module.css";

const LIST = "/teacher/website/posts";

type Draft = {
  type: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover: PostCover | null;
  coverAlt: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
};

const draftOf = (post: BlogPost | null, type: string): Draft => ({
  type: post?.type ?? type,
  title: post?.title ?? "",
  slug: post?.slug ?? "",
  excerpt: post?.excerpt ?? "",
  content: post?.content ?? "",
  cover: post?.coverUrl && post.coverKey ? { url: post.coverUrl, key: post.coverKey } : null,
  coverAlt: post?.coverAlt ?? "",
  tags: post?.tags ?? [],
  seoTitle: post?.seoTitle ?? "",
  seoDescription: post?.seoDescription ?? "",
});

/** The start of the text, as the website uses it for a post without a summary. */
const textStart = (html: string) =>
  html
    .slice(0, 2000)
    .replace(/<[^>]*>|&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);

const PILLS: Record<PostStatus, { status: TeacherItemStatus; label: string }> = {
  published: { status: "live", label: "Published" },
  scheduled: { status: "scheduled", label: "Scheduled" },
  draft: { status: "draft", label: "Draft" },
};

const formatTime = (value: Date) =>
  value.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });

/** A moment as a datetime-local box writes it, in the teacher's own time zone. */
const toLocalInput = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const Field = ({ id, label, hint, children }: { id: string; label: string; hint?: React.ReactNode; children: React.ReactNode }) => (
  <div className={styles.field}>
    <label className={styles.label} htmlFor={id}>
      {label}
    </label>
    {children}
    {hint && (
      <p id={`${id}-hint`} className={styles.hint}>
        {hint}
      </p>
    )}
  </div>
);

type SaveMode = "publish" | "schedule" | "keep" | "draft";

const EditPost = ({ site, post, blog, newType }: { site: BlogSite; post: BlogPost | null; blog: PostsData | undefined; newType: string }) => {
  const navigate = useNavigate();
  const save = useSaveBlogPost();
  const remove = useRemoveBlogPost();
  const [draft, setDraft] = useState(() => draftOf(post, newType));
  const [initialContent] = useState(draft.content);
  const hasBeenLive = post?.publishedAt != null;
  // An address made from the title follows it until the teacher types one or the post goes live.
  const [slugTyped, setSlugTyped] = useState(() => post !== null && (hasBeenLive || post.slug !== toPostSlug(post.title)));
  const [seenAt, setSeenAt] = useState(post?.updatedAt ?? null);
  const [dirty, setDirty] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [goLiveAt, setGoLiveAt] = useState(() => (post?.publishAt ? toLocalInput(post.publishAt) : ""));
  const latest = useRef(draft);
  latest.current = draft;

  const status: PostStatus = post ? postStatus(post) : "draft";
  const published = status === "published";
  const busy = save.isPending || remove.isPending || uploads > 0;
  // The first save opens the post at its own address, which would drop anything typed meanwhile.
  const locked = !site.canChange || (!post && save.isPending);
  const untitled = !draft.title.trim();
  const written = hasPostContent(draft.content);
  const guard = useUnsavedChangesGuard(dirty && !remove.isSuccess);

  const change = (part: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...part }));
    setDirty(true);
  };
  const setUploading = (on: boolean) => setUploads((count) => count + (on ? 1 : -1));

  const submit = (mode: SaveMode) => {
    if (busy) return;
    const sent = draft;
    const publishAt = mode === "schedule" ? new Date(goLiveAt) : mode === "keep" ? (post?.publishAt ?? null) : null;
    save.mutate(
      {
        id: post?.id ?? null,
        type: sent.type,
        title: sent.title.trim(),
        slug: slugTyped ? sent.slug : "",
        excerpt: sent.excerpt.trim(),
        content: sent.content,
        coverKey: sent.cover?.key ?? null,
        coverAlt: sent.coverAlt.trim(),
        published: mode === "publish",
        publishAt,
        tags: sent.tags,
        seoTitle: sent.seoTitle.trim(),
        seoDescription: sent.seoDescription.trim(),
        updatedAt: seenAt,
      },
      {
        onSuccess: ({ post: saved }) => {
          setSeenAt(saved.updatedAt);
          setDirty(latest.current !== sent);
          setDraft((current) => (current === sent ? { ...current, slug: saved.slug } : current));
          toast.success(
            mode === "publish"
              ? published
                ? "Changes published."
                : "Post published."
              : mode === "schedule"
                ? "Post scheduled."
                : mode === "keep"
                  ? "Changes saved."
                  : published
                    ? "Post unpublished."
                    : status === "scheduled"
                      ? "Moved back to drafts."
                      : "Draft saved."
          );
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

  const types = allPostTypes(blog?.ownTypes ?? [], [...(blog?.posts ?? []).map((one) => one.type), draft.type]);
  const type = types.find((one) => one.slug === draft.type) ?? { slug: draft.type, name: "Post", label: "Posts" };
  const address = slugTyped ? toPostSlug(draft.slug) : toPostSlug(draft.title);
  const path = storePostPath(address || "post", draft.type);
  const moved = post !== null && hasBeenLive && path !== storePostPath(post.slug, post.type);
  const addressHint = moved
    ? "Links to the old address will open the new one."
    : slugTyped
      ? "Use English letters and numbers."
      : "Made from the title. Type here to choose your own.";
  const searchHost = site.url?.replace(/^https?:\/\//, "") ?? "your website";
  const scheduleOff = busy || untitled || !written || !goLiveAt || (!dirty && post?.publishAt != null && goLiveAt === toLocalInput(post.publishAt));

  const checks = [
    { label: "Title", done: !untitled, needed: true },
    { label: "Text", done: written, needed: true },
    { label: "Thumbnail", done: draft.cover !== null, needed: false },
    { label: "Description of the thumbnail", done: Boolean(draft.coverAlt.trim()), needed: false },
    { label: "Excerpt or search description", done: Boolean(draft.excerpt.trim() || draft.seoDescription.trim()), needed: false },
  ];

  return (
    <section className={styles.panel} aria-label="Post">
      <div className={styles.top}>
        <Button size="sm" variant="ghost" onClick={() => guard.leave(LIST)}>
          <ArrowLeft size={16} aria-hidden="true" /> Posts
        </Button>
        <div className={styles.state}>
          <span className={styles.type}>{type.name}</span>
          <TeacherStatusPill {...PILLS[status]} />
        </div>
      </div>

      {!site.canChange && (
        <p className={styles.notice} role="status">
          {site.state === "suspended"
            ? "Your website is suspended, so this post cannot be changed."
            : "Your plan does not include a website right now. You can still unpublish or delete this post."}
        </p>
      )}

      <Tabs defaultValue="content">
        <div className={styles.tabs}>
          <TabsList>
            <TabsTrigger value="content">Content</TabsTrigger>
            <TabsTrigger value="media">Media</TabsTrigger>
            <TabsTrigger value="settings">SEO and settings</TabsTrigger>
            <TabsTrigger value="publishing">Publishing</TabsTrigger>
          </TabsList>
        </div>

        {/* Kept in the page behind the other tabs, so the editor keeps its text and undo steps. */}
        <TabsContent value="content" forceMount className={styles.tab}>
          <Field id="post-title" label="Title">
            <Input
              id="post-title"
              value={draft.title}
              maxLength={MAX_POST_TITLE}
              placeholder="How to prepare for SSC CGL in 90 days"
              disabled={locked}
              onChange={(event) => change({ title: event.target.value })}
            />
          </Field>
          <Field
            id="post-address"
            label="Web address"
            hint={
              <>
                Opens at <strong>{path}</strong>. {addressHint}
              </>
            }
          >
            <Input
              id="post-address"
              value={slugTyped ? draft.slug : address}
              maxLength={MAX_POST_SLUG}
              placeholder="ssc-cgl-90-day-plan"
              disabled={locked}
              aria-describedby="post-address-hint"
              onChange={(event) => {
                setSlugTyped(true);
                change({ slug: event.target.value });
              }}
              onBlur={() => {
                if (!slugTyped) return;
                const tidy = toPostSlug(draft.slug);
                if (!tidy && !hasBeenLive) setSlugTyped(false);
                else if (tidy !== draft.slug) setDraft((current) => ({ ...current, slug: tidy || (post?.slug ?? "") }));
              }}
            />
          </Field>
          <Field id="post-excerpt" label="Excerpt (optional)" hint="A sentence or two shown in your list of posts. Left blank, the start of the text is used.">
            <Textarea
              id="post-excerpt"
              rows={2}
              value={draft.excerpt}
              maxLength={MAX_POST_EXCERPT}
              disabled={locked}
              aria-describedby="post-excerpt-hint"
              onChange={(event) => change({ excerpt: event.target.value })}
            />
          </Field>
          <div className={styles.field}>
            <span id="post-text" className={styles.label}>
              Text
            </span>
            <StorePageEditor
              article
              initialContent={initialContent}
              labelledBy="post-text"
              disabled={locked}
              onChange={(content) => change({ content })}
              onUploadingChange={setUploading}
            />
          </div>
        </TabsContent>

        <TabsContent value="media" forceMount className={styles.tab}>
          <div className={styles.field}>
            <span className={styles.label}>Thumbnail (optional)</span>
            <PostCoverField cover={draft.cover} disabled={locked} onChange={(cover) => change({ cover })} onUploadingChange={setUploading} />
            <p className={styles.hint}>Shown in your list of posts, at the top of the post, and when somebody shares its link.</p>
          </div>
          <Field id="post-alt" label="Describe the thumbnail" hint="Read aloud to people who cannot see it, and used by search engines.">
            <Input
              id="post-alt"
              value={draft.coverAlt}
              maxLength={MAX_POST_COVER_ALT}
              placeholder="Student solving a practice paper at a desk"
              disabled={locked}
              aria-describedby="post-alt-hint"
              onChange={(event) => change({ coverAlt: event.target.value })}
            />
          </Field>
        </TabsContent>

        <TabsContent value="settings" className={styles.tab}>
          <Field id="post-type" label="Content type" hint={`Listed on your website under ${type.label}. The type is the first part of the post's address.`}>
            <Select value={draft.type} disabled={locked || !blog} onValueChange={(slug) => change({ type: slug })}>
              <SelectTrigger id="post-type" className={styles.select} aria-describedby="post-type-hint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {types.map((one) => (
                  <SelectItem key={one.slug} value={one.slug}>
                    {one.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="post-tags" label="Tags (optional)" hint="Press Enter or type a comma after each tag. Each one opens a page of posts with the same tag.">
            <PostTagsField id="post-tags" tags={draft.tags} disabled={locked} describedBy="post-tags-hint" onChange={(tags) => change({ tags })} />
          </Field>
          <Field
            id="post-seo-title"
            label="Search title (optional)"
            hint={`${draft.seoTitle.length} characters. Search engines show about 60. Left blank, the title is used.`}
          >
            <Input
              id="post-seo-title"
              value={draft.seoTitle}
              maxLength={MAX_POST_SEO_TITLE}
              placeholder={draft.title}
              disabled={locked}
              aria-describedby="post-seo-title-hint"
              onChange={(event) => change({ seoTitle: event.target.value })}
            />
          </Field>
          <Field
            id="post-seo-text"
            label="Search description (optional)"
            hint={`${draft.seoDescription.length} characters. Search engines show about 160. Left blank, the excerpt is used.`}
          >
            <Textarea
              id="post-seo-text"
              rows={3}
              value={draft.seoDescription}
              maxLength={MAX_POST_SEO_DESCRIPTION}
              disabled={locked}
              aria-describedby="post-seo-text-hint"
              onChange={(event) => change({ seoDescription: event.target.value })}
            />
          </Field>
          <div className={styles.field}>
            <span className={styles.label}>In search results</span>
            <div className={styles.result}>
              <span className={styles.resultPath}>{searchHost + path}</span>
              <span className={styles.resultTitle}>{draft.seoTitle.trim() || draft.title.trim() || "Your title"}</span>
              <span className={styles.resultText}>
                {draft.seoDescription.trim() || draft.excerpt.trim() || textStart(draft.content) || "The start of your post."}
              </span>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="publishing" className={styles.tab}>
          <div className={styles.field}>
            <span className={styles.label}>Status</span>
            <p className={styles.statusText}>
              {published && post?.publishedAt
                ? `On your website since ${formatTime(post.publishedAt)}.`
                : status === "scheduled" && post?.publishAt
                  ? `Goes live by itself on ${formatTime(post.publishAt)}.`
                  : "Only you and your team can see this post."}
            </p>
          </div>
          <div className={styles.field}>
            <span className={styles.label}>{published ? "Checklist" : "Before you publish"}</span>
            <ul className={styles.checks}>
              {checks.map((check) => (
                <li key={check.label} className={styles.check} data-done={check.done}>
                  {check.done ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
                  {check.label}
                  <span className={styles.checkNote}>{check.done ? "added" : check.needed ? "needed" : "optional"}</span>
                </li>
              ))}
            </ul>
          </div>
          {!published && site.canChange && (
            <Field id="post-go-live" label="Publish later" hint="Uses the time on this device. The post goes live within a minute or two of it.">
              <div className={styles.schedule}>
                <Input
                  id="post-go-live"
                  type="datetime-local"
                  value={goLiveAt}
                  min={toLocalInput(new Date())}
                  disabled={locked}
                  aria-describedby="post-go-live-hint"
                  onChange={(event) => setGoLiveAt(event.target.value)}
                />
                <Button type="button" variant="outline" disabled={scheduleOff} onClick={() => submit("schedule")}>
                  {status === "scheduled" ? "Change time" : "Schedule"}
                </Button>
                {status === "scheduled" && (
                  <Button type="button" variant="ghost" disabled={busy || untitled} onClick={() => submit("draft")}>
                    Cancel schedule
                  </Button>
                )}
              </div>
            </Field>
          )}
          {post && site.state !== "suspended" && (
            <div className={styles.field}>
              <span className={styles.label}>Delete</span>
              <p className={styles.hint}>A deleted post cannot be brought back. To hide one for now, unpublish it.</p>
              <div>
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmRemove(true)} disabled={busy}>
                  Delete post
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <div className={styles.actions}>
        {site.canChange && (
          <Button onClick={() => submit("publish")} disabled={busy || untitled || !written || (published && !dirty)}>
            {save.isPending ? "Saving..." : published ? "Publish changes" : status === "scheduled" ? "Publish now" : "Publish"}
          </Button>
        )}
        {site.canChange && !published && (
          <Button
            variant="outline"
            onClick={() => submit(status === "scheduled" ? "keep" : "draft")}
            disabled={busy || untitled || (status === "scheduled" && !written) || (post !== null && !dirty)}
          >
            {status === "scheduled" ? "Save changes" : "Save as draft"}
          </Button>
        )}
        {published && site.state !== "suspended" && (
          <Button variant="outline" onClick={() => submit("draft")} disabled={busy || untitled}>
            Unpublish
          </Button>
        )}
        {post && published && site.url && (
          <Button asChild variant="ghost">
            <a href={`${site.url}${storePostPath(post.slug, post.type)}`} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open post
            </a>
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

const TeacherWebsitePostPage: React.FC = () => {
  const { postId = "" } = useParams<{ postId: string }>();
  const [params, setParams] = useSearchParams();
  const isNew = postId === "new";
  const id = /^[1-9]\d{0,8}$/.test(postId) ? Number(postId) : null;
  const blog = useTeacherBlog();
  const saved = useTeacherBlogPost(id);
  const site = isNew ? blog.data?.site : saved.data?.site;
  const error = isNew ? blog.error : id === null ? new Error("This post does not exist.") : saved.error;
  const chosen = params.get("type");
  const ownTypes = blog.data?.ownTypes ?? [];
  const usedTypes = (blog.data?.posts ?? []).map((post) => post.type);
  const types = allPostTypes(ownTypes, usedTypes.length > 0 ? usedTypes : [firstPostType(ownTypes)]);
  const newType = chosen === DEFAULT_POST_TYPE || types.some((type) => type.slug === chosen) ? chosen : null;

  const loading = (
    <div className={styles.panel} aria-busy="true">
      <Skeleton style={{ height: "2rem", width: "40%" }} />
      <Skeleton style={{ height: "24rem", width: "100%" }} />
    </div>
  );
  const problem = (
    <section className={styles.panel} role="alert">
      <p className={styles.hint}>{error?.message ?? "You need a website on your plan before you can write a post."}</p>
      <div className={styles.actions}>
        <Button asChild size="sm" variant="outline">
          <Link to={LIST}>Back to Posts</Link>
        </Button>
      </div>
    </section>
  );

  let body = loading;
  if (site && isNew && site.canChange) {
    body = newType ? (
      <EditPost key="new" site={site} post={null} blog={blog.data} newType={newType} />
    ) : (
      <PostTypeChooser types={types} onChoose={(type) => setParams({ type })} />
    );
  } else if (site && saved.data) {
    // The types come with the list. Without it the post can still be edited.
    body =
      blog.data || blog.error ? (
        <EditPost key={postId} site={site} post={saved.data.post} blog={blog.data} newType={saved.data.post.type} />
      ) : (
        loading
      );
  } else if (site || error) {
    body = problem;
  }

  return (
    <>
      <Helmet>
        <title>{`${saved.data?.post.title ?? "New post"} - Posts - TeachApp - Testkart`}</title>
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title={isNew ? "New post" : "Edit post"} />
        {body}
      </div>
    </>
  );
};

export default TeacherWebsitePostPage;