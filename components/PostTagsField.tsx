import React, { useState } from "react";
import { X } from "lucide-react";
import { MAX_POST_TAG, MAX_POST_TAGS, tidyTags } from "../helpers/storePosts";
import { Input } from "./Input";
import styles from "./PostTagsField.module.css";

/** Tags as removable chips. Enter, a comma or leaving the box adds what was typed. */
export const PostTagsField = ({
  id,
  tags,
  disabled,
  describedBy,
  onChange,
}: {
  id: string;
  tags: string[];
  disabled: boolean;
  describedBy: string;
  onChange: (tags: string[]) => void;
}) => {
  const [text, setText] = useState("");
  const full = tags.length >= MAX_POST_TAGS;

  const add = (typed: string) => {
    setText("");
    const next = tidyTags([...tags, ...typed.split(",").map((tag) => tag.trim().slice(0, MAX_POST_TAG))]).slice(0, MAX_POST_TAGS);
    if (next.length !== tags.length) onChange(next);
  };

  return (
    <div className={styles.field}>
      {tags.length > 0 && (
        <ul className={styles.tags}>
          {tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              {tag}
              {!disabled && (
                <button type="button" className={styles.remove} aria-label={`Remove ${tag}`} onClick={() => onChange(tags.filter((one) => one !== tag))}>
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        value={text}
        placeholder={full ? `Up to ${MAX_POST_TAGS} tags` : "SSC CGL, preparation"}
        disabled={disabled || full}
        aria-describedby={describedBy}
        onChange={(event) => (event.target.value.includes(",") ? add(event.target.value) : setText(event.target.value))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            add(text);
          }
        }}
        onBlur={() => text.trim() && add(text)}
      />
    </div>
  );
};