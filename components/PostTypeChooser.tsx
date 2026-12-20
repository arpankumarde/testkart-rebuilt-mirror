import React from "react";
import { FileText } from "lucide-react";
import { MAX_OWN_POST_TYPES, type StorePostType } from "../helpers/storePosts";
import { PostTypeForm } from "./PostTypeForm";
import styles from "./PostTypeChooser.module.css";

/** The first step of a new post: what kind of content it is. */
export const PostTypeChooser = ({ types, onChoose }: { types: StorePostType[]; onChoose: (slug: string) => void }) => (
  <section className={styles.chooser} aria-labelledby="post-type-title">
    <h2 id="post-type-title" className={styles.title}>
      What are you writing?
    </h2>
    <ul className={styles.choices}>
      {types.map((type) => (
        <li key={type.slug}>
          <button type="button" className={styles.choice} onClick={() => onChoose(type.slug)}>
            <span className={styles.icon} aria-hidden="true">
              <FileText size={20} />
            </span>
            <span className={styles.text}>
              <span className={styles.name}>{type.name}</span>
              <span>/{type.slug}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
    {types.length < MAX_OWN_POST_TYPES && (
      <div className={styles.own}>
        <h3 className={styles.name}>Something else?</h3>
        <PostTypeForm types={types} onSaved={(type) => onChoose(type.slug)} />
      </div>
    )}
  </section>
);
