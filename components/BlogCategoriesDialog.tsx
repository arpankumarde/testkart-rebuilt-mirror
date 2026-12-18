import React, { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { BlogCategory, BlogPostSummary } from "../endpoints/teacher/blog/list_GET.schema";
import { MAX_CATEGORY_NAME } from "../helpers/storePosts";
import { useRemoveBlogCategory, useSaveBlogCategory } from "../helpers/useTeacherBlog";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./Dialog";
import { Input } from "./Input";
import styles from "./BlogCategoriesDialog.module.css";

interface BlogCategoriesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: BlogCategory[];
  posts: BlogPostSummary[];
}

type Active = { id: number; mode: "rename" | "delete"; name: string };

/** Adds, renames and deletes the categories of the website blog. */
export const BlogCategoriesDialog: React.FC<BlogCategoriesDialogProps> = ({ open, onOpenChange, categories, posts }) => {
  const [newName, setNewName] = useState("");
  const [active, setActive] = useState<Active | null>(null);
  const save = useSaveBlogCategory();
  const remove = useRemoveBlogCategory();
  const busy = save.isPending || remove.isPending;
  const onError = (error: Error) => toast.error(error.message);

  const changeOpen = (next: boolean) => {
    setNewName("");
    setActive(null);
    onOpenChange(next);
  };

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !newName.trim()) return;
    save.mutate({ id: null, name: newName.trim() }, { onSuccess: () => setNewName(""), onError });
  };

  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !active?.name.trim()) return;
    save.mutate({ id: active.id, name: active.name.trim() }, { onSuccess: () => setActive(null), onError });
  };

  const row = (category: BlogCategory) => {
    const count = posts.filter((post) => post.categoryIds.includes(category.id)).length;
    const mode = active?.id === category.id ? active.mode : null;

    if (active && mode === "rename") {
      return (
        <form className={styles.edit} onSubmit={rename}>
          <Input
            autoFocus
            value={active.name}
            maxLength={MAX_CATEGORY_NAME}
            aria-label={`New name for ${category.name}`}
            disabled={busy}
            onChange={(event) => setActive({ ...active, name: event.target.value })}
          />
          <Button type="submit" size="sm" disabled={busy || !active.name.trim()}>
            {save.isPending ? "Saving..." : "Save"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setActive(null)} disabled={busy}>
            Cancel
          </Button>
        </form>
      );
    }

    if (mode === "delete") {
      return (
        <>
          <p className={styles.text}>
            Delete <strong>{category.name}</strong>? {count > 0 ? "Its posts are kept." : ""}
          </p>
          <div className={styles.actions}>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy}
              onClick={() => remove.mutate(category.id, { onSuccess: () => setActive(null), onError })}
            >
              {remove.isPending ? "Deleting..." : "Delete"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setActive(null)} disabled={busy}>
              Keep
            </Button>
          </div>
        </>
      );
    }

    return (
      <>
        <p className={styles.text}>
          <span className={styles.name}>{category.name}</span>
          <span className={styles.count}>{count === 1 ? "1 post" : `${count} posts`}</span>
        </p>
        <div className={styles.actions}>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            aria-label={`Rename ${category.name}`}
            onClick={() => setActive({ id: category.id, mode: "rename", name: category.name })}
          >
            Rename
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label={`Delete ${category.name}`}
            onClick={() => setActive({ id: category.id, mode: "delete", name: category.name })}
          >
            Delete
          </Button>
        </div>
      </>
    );
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Blog categories</DialogTitle>
          <DialogDescription>
            Group your posts by topic. Choose the categories of a post when you edit it.
          </DialogDescription>
        </DialogHeader>
        <form className={styles.edit} onSubmit={add}>
          <Input
            value={newName}
            maxLength={MAX_CATEGORY_NAME}
            placeholder="New category"
            aria-label="New category name"
            disabled={busy}
            onChange={(event) => setNewName(event.target.value)}
          />
          <Button type="submit" disabled={busy || !newName.trim()}>
            <Plus size={16} aria-hidden="true" /> Add
          </Button>
        </form>
        {categories.length > 0 ? (
          <ul className={styles.list}>
            {categories.map((category) => (
              <li key={category.id} className={styles.row}>
                {row(category)}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>No categories yet.</p>
        )}
      </DialogContent>
    </Dialog>
  );
};