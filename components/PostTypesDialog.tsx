import React, { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { BlogPostSummary } from "../endpoints/teacher/blog/list_GET.schema";
import type { StorePostType } from "../helpers/storePosts";
import { useRemovePostType } from "../helpers/useTeacherBlog";
import { Button } from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./Dialog";
import { PostTypeForm } from "./PostTypeForm";
import styles from "./PostTypesDialog.module.css";

interface PostTypesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: StorePostType[];
  posts: BlogPostSummary[];
}

/** The content types of the teacher's posts, to add, edit and delete. */
export const PostTypesDialog: React.FC<PostTypesDialogProps> = ({ open, onOpenChange, types, posts }) => {
  const [editing, setEditing] = useState<string | null>(null);
  const remove = useRemovePostType();

  const changeOpen = (next: boolean) => {
    setEditing(null);
    onOpenChange(next);
  };

  const row = (type: StorePostType) => {
    if (editing === type.slug) {
      const close = () => setEditing(null);
      return <PostTypeForm types={types} editing={type} onSaved={close} onCancel={close} />;
    }
    const count = posts.filter((post) => post.type === type.slug).length;
    return (
      <>
        <p className={styles.text}>
          <span className={styles.name}>{type.name}</span>
          <span className={styles.count}>
            /{type.slug}, {count === 1 ? "1 post" : `${count} posts`}
          </span>
        </p>
        <div className={styles.actions}>
          <Button
            size="icon"
            variant="outline"
            disabled={remove.isPending}
            title="Rename"
            aria-label={`Rename ${type.name}`}
            onClick={() => setEditing(type.slug)}
          >
            <Pencil aria-hidden="true" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            disabled={remove.isPending || count > 0}
            title="Delete"
            aria-label={`Delete ${type.name}`}
            onClick={() => remove.mutate(type.slug, { onError: (error) => toast.error(error.message) })}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </>
    );
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Content types</DialogTitle>
          <DialogDescription>
            Each type gets its own page and its own place in your website's menu. A type with posts cannot be deleted.
          </DialogDescription>
        </DialogHeader>
        <PostTypeForm types={types} />
        {types.length > 0 ? (
          <ul className={styles.list}>
            {types.map((type) => (
              <li key={type.slug} className={styles.row}>
                {row(type)}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>You have no content types yet.</p>
        )}
      </DialogContent>
    </Dialog>
  );
};
