import React, { useId, useState } from "react";
import { ArrowLeft, Monitor, Newspaper, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { POST_LAYOUTS, type PostLayout } from "../helpers/storeAppearance";
import { allPostTypes } from "../helpers/storePosts";
import { useTeacherBlog } from "../helpers/useTeacherBlog";
import { useSaveStoreAppearance } from "../helpers/useTeacherStore";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { Button } from "./Button";
import { StoreAppearanceLoader } from "./StoreAppearanceLoader";
import panel from "./StoreDomainSection.module.css";
import theme from "./StoreThemeSection.module.css";
import styles from "./PostLayoutForm.module.css";

const LAYOUTS: Record<PostLayout, { name: string; text: string }> = {
  list: { name: "List", text: "One post per row, with the thumbnail at the side. Good for news and long lists." },
  cards: { name: "Cards", text: "A compact grid with the thumbnail, title, type and date." },
  simple: { name: "Simple list", text: "Only the title, type and date, with no thumbnails. Quick to scan." },
};

type PreviewPost = { id: number; title: string; summary: string; coverUrl: string | null; label: string; date: string };

const SAMPLES: PreviewPost[] = [
  { title: "How to prepare for SSC CGL in 90 days", summary: "A week by week plan that covers every section, with time left for revision and mock tests.", label: "Blog" },
  { title: "RRB NTPC application dates announced", summary: "When the form opens, the last date, the fee and the documents to keep ready before you apply.", label: "Exam notifications" },
  { title: "This week in current affairs", summary: "Appointments, awards, sports and government schemes, sorted so you can revise them in ten minutes.", label: "Current affairs" },
  { title: "Percentages made simple", summary: "Three shortcuts that solve most percentage questions without a long calculation.", label: "Articles" },
].map((post, index) => ({ ...post, id: -1 - index, coverUrl: null, date: "12 December 2026" }));

const formatDate = (value: Date) => value.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const LayoutForm = ({ current, backTo }: { current: PostLayout; backTo: string }) => {
  const id = useId();
  const [saved, setSaved] = useState(current);
  const [layout, setLayout] = useState(saved);
  const [phone, setPhone] = useState(false);
  const { data: blog } = useTeacherBlog();
  const save = useSaveStoreAppearance();
  const guard = useUnsavedChangesGuard(layout !== saved);

  const types = allPostTypes(blog?.ownTypes ?? [], (blog?.posts ?? []).map((post) => post.type));
  const own = (blog?.posts ?? [])
    .filter((post) => post.published)
    .slice(0, SAMPLES.length)
    .map(
      (post): PreviewPost => ({
        id: post.id,
        title: post.title,
        summary: post.summary,
        coverUrl: post.coverUrl,
        label: types.find((type) => type.slug === post.type)?.label ?? "",
        date: post.publishedAt ? formatDate(post.publishedAt) : "",
      })
    );
  const posts = [...own, ...SAMPLES].slice(0, SAMPLES.length);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (save.isPending || layout === saved) return;
    save.mutate(
      { postLayout: layout },
      {
        onSuccess: (next) => {
          setSaved(next.postLayout);
          toast.success("Layout saved.");
        },
        onError: (error) => toast.error(error.message),
      }
    );
  };

  return (
    <>
      <section className={panel.panel} aria-label="Post layout">
        <div>
          <Button type="button" size="sm" variant="ghost" onClick={() => guard.leave(backTo)}>
            <ArrowLeft size={16} aria-hidden="true" /> Posts
          </Button>
        </div>
        <p className={panel.text}>Choose how your posts are shown on your website. Only posts change. Every layout adjusts itself to phones and tablets.</p>
        <form className={theme.form} onSubmit={submit}>
          <fieldset className={`${theme.options} ${styles.options}`} disabled={save.isPending} aria-label="Post layout">
            {POST_LAYOUTS.map((key) => (
              <label key={key} className={theme.option}>
                <span className={styles.sketch} data-layout={key} aria-hidden="true">
                  {(key === "cards" ? [0, 1, 2, 3, 4, 5] : key === "list" ? [0, 1, 2] : [0, 1, 2, 3]).map((tile) => (
                    <span key={tile} className={styles.tile}>
                      {key !== "simple" && <span className={styles.tilePicture} />}
                      <span className={styles.tileLines}>
                        <span />
                        <span />
                      </span>
                    </span>
                  ))}
                </span>
                <span className={theme.choice}>
                  <input
                    type="radio"
                    className={theme.radio}
                    name={`${id}-layout`}
                    value={key}
                    checked={layout === key}
                    aria-describedby={`${id}-${key}-text`}
                    onChange={() => setLayout(key)}
                  />
                  <span className={theme.name}>{LAYOUTS[key].name}</span>
                </span>
                <span id={`${id}-${key}-text`} className={panel.note}>
                  {LAYOUTS[key].text}
                </span>
              </label>
            ))}
          </fieldset>
          <div className={panel.actions}>
            <Button type="submit" disabled={save.isPending || layout === saved}>
              {save.isPending ? "Saving..." : "Save layout"}
            </Button>
          </div>
        </form>
      </section>

      <section className={panel.panel} aria-labelledby={`${id}-preview`}>
        <div className={styles.previewTop}>
          <h2 id={`${id}-preview`} className={panel.title}>
            Preview
          </h2>
          <div className={styles.widths} role="group" aria-label="Preview size">
            <Button type="button" size="sm" variant={phone ? "ghost" : "secondary"} aria-pressed={!phone} onClick={() => setPhone(false)}>
              <Monitor size={16} aria-hidden="true" /> Desktop
            </Button>
            <Button type="button" size="sm" variant={phone ? "secondary" : "ghost"} aria-pressed={phone} onClick={() => setPhone(true)}>
              <Smartphone size={16} aria-hidden="true" /> Phone
            </Button>
          </div>
        </div>
        {own.length < SAMPLES.length && (
          <p className={panel.note}>{own.length ? "Example posts fill the places you have not used yet." : "These are example posts. Yours appear here once published."}</p>
        )}
        <div className={styles.screen} data-phone={phone}>
          <ul className={styles.posts} data-layout={layout}>
            {posts.map((post) => (
              <li key={post.id} className={styles.post}>
                {layout === "simple" ? null : post.coverUrl ? (
                  <img src={post.coverUrl} alt="" className={styles.picture} loading="lazy" />
                ) : (
                  <span className={styles.picture} aria-hidden="true">
                    <Newspaper size={24} />
                  </span>
                )}
                <div className={styles.words}>
                  <p className={styles.meta}>
                    {post.label && <strong>{post.label}</strong>}
                    <span>{post.date}</span>
                  </p>
                  <p className={styles.postTitle}>{post.title}</p>
                  {layout === "list" && post.summary && <p className={styles.summary}>{post.summary}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {guard.dialog}
    </>
  );
};

/** How the website lays out its posts, with a preview that follows the choice before it is saved. */
export const PostLayoutForm = ({ backTo }: { backTo: string }) => (
  <StoreAppearanceLoader>{(appearance) => <LayoutForm current={appearance.postLayout} backTo={backTo} />}</StoreAppearanceLoader>
);