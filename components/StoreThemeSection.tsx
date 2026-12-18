import React, { useId, useState } from "react";
import { toast } from "sonner";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { STORE_THEMES, type StoreTheme } from "../helpers/storeTheme";
import { useSaveStoreTheme } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import panel from "./StoreDomainSection.module.css";
import styles from "./StoreThemeSection.module.css";

const THEMES: Record<StoreTheme, { name: string; text: string }> = {
  playful: { name: "Playful", text: "Warm and colourful, with rounded cards." },
  classic: { name: "Classic", text: "Clean white pages with deep blue." },
};

/** The design of the teacher's website. Content stays the same in every theme. */
export const StoreThemeSection = ({ info }: { info: StoreInfo }) => {
  const id = useId();
  const [theme, setTheme] = useState(info.theme);
  const save = useSaveStoreTheme();
  const changed = theme !== info.theme;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (save.isPending || !changed) return;
    save.mutate(theme, {
      onSuccess: (saved) => {
        setTheme(saved.theme);
        toast.success("Theme saved.");
      },
      onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again."),
    });
  };

  return (
    <section className={panel.panel} aria-label="Theme">
      <p className={panel.text}>Choose how your website looks. Your products, pages and details stay the same.</p>
      <form className={styles.form} onSubmit={submit}>
        <fieldset className={styles.options} disabled={!info.canChange || save.isPending} aria-label="Theme">
          {STORE_THEMES.map((key) => (
            <label key={key} className={styles.option}>
              <span className={styles.sample} data-look={key} aria-hidden="true">
                <span className={styles.bar}>
                  <span className={styles.logo} />
                  <span className={styles.button} />
                </span>
                <span className={styles.heading} />
                <span className={styles.line} />
                <span className={styles.cards}>
                  <span className={styles.card} />
                  <span className={styles.card} />
                  <span className={styles.card} />
                </span>
              </span>
              <span className={styles.choice}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-theme`}
                  value={key}
                  checked={theme === key}
                  aria-describedby={`${id}-${key}-text`}
                  onChange={() => setTheme(key)}
                />
                <span className={styles.name}>{THEMES[key].name}</span>
              </span>
              <span id={`${id}-${key}-text`} className={panel.note}>
                {THEMES[key].text}
              </span>
            </label>
          ))}
        </fieldset>
        <div className={panel.actions}>
          <Button type="submit" disabled={!info.canChange || save.isPending || !changed}>
            {save.isPending ? "Saving..." : "Save theme"}
          </Button>
        </div>
      </form>
    </section>
  );
};