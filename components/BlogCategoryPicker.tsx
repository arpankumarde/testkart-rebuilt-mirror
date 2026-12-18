import React, { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { BlogCategory } from "../endpoints/teacher/blog/list_GET.schema";
import { MAX_CATEGORY_NAME } from "../helpers/storePosts";
import { useSaveBlogCategory } from "../helpers/useTeacherBlog";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { Input } from "./Input";
import styles from "./BlogCategoryPicker.module.css";

interface BlogCategoryPickerProps {
  categories: BlogCategory[];
  selected: number[];
  onToggle: (id: number, on: boolean) => void;
  labelledBy: string;
  disabled?: boolean;
}

/** The categories of one website blog post, with a box to add a new one. */
export const BlogCategoryPicker: React.FC<BlogCategoryPickerProps> = ({ categories, selected, onToggle, labelledBy, disabled = false }) => {
  const [name, setName] = useState("");
  const save = useSaveBlogCategory();
  const wanted = name.trim();

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (!wanted || disabled || save.isPending) return;
    const known = categories.find((category) => category.name.toLowerCase() === wanted.toLowerCase());
    if (known) {
      onToggle(known.id, true);
      setName("");
      return;
    }
    save.mutate(
      { id: null, name: wanted },
      {
        onSuccess: ({ category }) => {
          onToggle(category.id, true);
          setName("");
        },
        onError: (error) => toast.error(error.message),
      }
    );
  };

  return (
    <div className={styles.picker} role="group" aria-labelledby={labelledBy}>
      {categories.length > 0 && (
        <div className={styles.options}>
          {categories.map((category) => {
            const on = selected.includes(category.id);
            return (
              <label key={category.id} className={`${styles.option} ${on ? styles.on : ""}`}>
                <Checkbox checked={on} disabled={disabled} onChange={(event) => onToggle(category.id, event.target.checked)} />
                <span>{category.name}</span>
              </label>
            );
          })}
        </div>
      )}
      {!disabled && (
        <form className={styles.add} onSubmit={add}>
          <Input
            value={name}
            maxLength={MAX_CATEGORY_NAME}
            placeholder="New category"
            aria-label="New category name"
            disabled={save.isPending}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" variant="outline" disabled={!wanted || save.isPending}>
            <Plus size={16} aria-hidden="true" /> {save.isPending ? "Adding..." : "Add"}
          </Button>
        </form>
      )}
    </div>
  );
};