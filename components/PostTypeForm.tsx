import React, { useId, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { isReservedTypeSlug, MAX_POST_TYPE_NAME, MAX_POST_TYPE_SLUG, toPostSlug, type StorePostType } from "../helpers/storePosts";
import { useSavePostType } from "../helpers/useTeacherBlog";
import { Button } from "./Button";
import { Input } from "./Input";
import styles from "./PostTypeForm.module.css";

interface PostTypeFormProps {
  types: StorePostType[];
  /** The type to change. Left out, the form adds one. */
  editing?: StorePostType;
  onSaved?: (type: StorePostType) => void;
  onCancel?: () => void;
}

/** The name and slug of a content type. A new type's slug follows the name until the teacher types one. */
export const PostTypeForm = ({ types, editing, onSaved, onCancel }: PostTypeFormProps) => {
  const id = useId();
  const [name, setName] = useState(editing?.name ?? "");
  const [typed, setTyped] = useState<string | null>(editing?.slug ?? null);
  const save = useSavePostType();

  const slug = toPostSlug(typed ?? name, MAX_POST_TYPE_SLUG);
  const moved = slug !== editing?.slug;
  const problem = !moved
    ? null
    : isReservedTypeSlug(slug)
      ? `Your website already uses /${slug}. Choose another slug.`
      : types.some((type) => type.slug === slug)
        ? `You already have a content type at /${slug}.`
        : null;
  const hint = !slug
    ? "The slug is the web address of the type. Use English letters and numbers."
    : editing && moved
      ? `Its posts move to /${slug}. Old links to /${editing.slug} open the new address.`
      : `Opens at /${slug} on your website.`;
  const unchanged = editing !== undefined && !moved && name.trim() === editing.name;
  const blocked = save.isPending || !name.trim() || !slug || problem !== null || unchanged;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (blocked) return;
    try {
      const { type } = await save.mutateAsync({ slug: editing?.slug ?? null, name: name.trim(), address: moved ? slug : undefined });
      if (!editing) {
        setName("");
        setTyped(null);
      }
      onSaved?.(type);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The content type was not saved. Try again.");
    }
  };

  return (
    <form className={styles.form} onSubmit={submit} aria-label={editing ? `Edit ${editing.name}` : "Add a content type"}>
      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor={`${id}-name`} className={styles.label}>
            Type
          </label>
          <Input
            id={`${id}-name`}
            autoFocus={editing !== undefined}
            value={name}
            maxLength={MAX_POST_TYPE_NAME}
            placeholder="Success stories"
            disabled={save.isPending}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-slug`} className={styles.label}>
            Slug
          </label>
          <Input
            id={`${id}-slug`}
            value={typed ?? slug}
            maxLength={MAX_POST_TYPE_SLUG}
            placeholder="success-stories"
            disabled={save.isPending}
            aria-invalid={problem !== null}
            aria-describedby={`${id}-hint`}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => typed !== null && setTyped(slug || editing?.slug || null)}
          />
        </div>
      </div>
      <p id={`${id}-hint`} className={styles.hint} data-problem={problem !== null} aria-live="polite">
        {problem ?? hint}
      </p>
      <div className={styles.buttons}>
        <Button type="submit" disabled={blocked}>
          {editing ? (
            save.isPending ? "Saving..." : "Save"
          ) : (
            <>
              <Plus size={16} aria-hidden="true" /> {save.isPending ? "Adding..." : "Add type"}
            </>
          )}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={save.isPending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
};
