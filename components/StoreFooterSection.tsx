import React, { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import type { StoreAppearanceInfo } from "../endpoints/teacher/store/appearance_GET.schema";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { arrangeFooter, FOOTER_COLUMN_TITLES, MAX_LINK_LABEL, toSavedLinks, type ArrangedColumn } from "../helpers/storeAppearance";
import { useSaveStoreAppearance } from "../helpers/useTeacherStore";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { Button } from "./Button";
import { Input } from "./Input";
import { StoreAppearanceLoader } from "./StoreAppearanceLoader";
import { StoreFooterPreview } from "./StoreFramePreview";
import { linksProblem, StoreLinksEditor } from "./StoreLinksEditor";
import { Switch } from "./Switch";
import panel from "./StoreDomainSection.module.css";
import styles from "./StoreFooterSection.module.css";

const startOf = ({ contents, footer, nav }: StoreAppearanceInfo) => ({
  columns: arrangeFooter(contents, footer, nav),
  showTagline: footer?.showTagline ?? true,
  showSocials: footer?.showSocials ?? true,
});

const FooterForm = ({ info, appearance }: { info: StoreInfo; appearance: StoreAppearanceInfo }) => {
  const [form, setForm] = useState(() => startOf(appearance));
  const [dirty, setDirty] = useState(false);
  const save = useSaveStoreAppearance();
  const guard = useUnsavedChangesGuard(dirty);
  const locked = !info.canChange || save.isPending;
  const problem = form.columns.map((column) => linksProblem(column.items)).find(Boolean) ?? null;

  const change = (part: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...part }));
    setDirty(true);
  };
  const changeColumn = (id: ArrangedColumn["id"], part: Partial<ArrangedColumn>) =>
    change({ columns: form.columns.map((column) => (column.id === id ? { ...column, ...part } : column)) });
  const moveColumn = (index: number, by: 1 | -1) => {
    const columns = [...form.columns];
    [columns[index], columns[index + by]] = [columns[index + by], columns[index]];
    change({ columns });
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (locked || !dirty || problem) return;
    save.mutate(
      {
        footer: {
          columns: form.columns.map(({ id, title, hidden, items }) => ({
            id,
            hidden,
            items: toSavedLinks(items),
            ...(title.trim() && title.trim() !== FOOTER_COLUMN_TITLES[id] ? { title: title.trim() } : {}),
          })),
          showTagline: form.showTagline,
          showSocials: form.showSocials,
        },
      },
      {
        onSuccess: (next) => {
          setForm(startOf(next));
          setDirty(false);
          toast.success("Footer saved.");
        },
        onError: (error) => toast.error(error.message),
      }
    );
  };

  const setting = (key: "showTagline" | "showSocials", name: string, text: string) => (
    <label className={panel.settingRow}>
      <span className={panel.settingText}>
        <span className={panel.label}>{name}</span>
        <span className={panel.note}>{text}</span>
      </span>
      <Switch checked={form[key]} disabled={locked} aria-label={name} onCheckedChange={(on) => change({ [key]: on })} />
    </label>
  );

  return (
    <form className={panel.panel} aria-label="Footer" onSubmit={submit}>
      <p className={panel.text}>
        {appearance.footer
          ? "Choose the columns at the bottom of your website and the links in each."
          : "Until you save your own footer, its first column repeats your menu."}
      </p>
      <StoreFooterPreview name={info.storeName} columns={form.columns} showTagline={form.showTagline} showSocials={form.showSocials} />
      {form.columns.map((column, index) => (
        <fieldset key={column.id} className={styles.column}>
          <legend className={panel.srOnly}>{column.title}</legend>
          <div className={styles.columnTop}>
            <Input
              value={column.title}
              maxLength={MAX_LINK_LABEL}
              aria-label={`Heading of the ${FOOTER_COLUMN_TITLES[column.id]} column`}
              disabled={locked}
              onChange={(event) => changeColumn(column.id, { title: event.target.value })}
              onBlur={() => !column.title.trim() && changeColumn(column.id, { title: FOOTER_COLUMN_TITLES[column.id] })}
            />
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Move ${column.title} earlier`}
              disabled={locked || index === 0}
              onClick={() => moveColumn(index, -1)}
            >
              <ArrowUp size={16} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={`Move ${column.title} later`}
              disabled={locked || index === form.columns.length - 1}
              onClick={() => moveColumn(index, 1)}
            >
              <ArrowDown size={16} aria-hidden="true" />
            </Button>
            <Switch
              checked={!column.hidden}
              disabled={locked}
              aria-label={`Show the ${column.title} column`}
              onCheckedChange={(on) => changeColumn(column.id, { hidden: !on })}
            />
          </div>
          {!column.hidden && (
            <StoreLinksEditor
              label={`${column.title} links`}
              links={column.items}
              disabled={locked}
              onChange={(items) => changeColumn(column.id, { items })}
            />
          )}
        </fieldset>
      ))}
      {setting("showTagline", "Tagline", "The short line under your name.")}
      {setting("showSocials", "Social links", "The accounts in your Testkart profile.")}
      <div className={panel.actions}>
        <Button type="submit" disabled={locked || !dirty || problem !== null}>
          {save.isPending ? "Saving..." : "Save footer"}
        </Button>
        {dirty && !save.isPending && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setForm(startOf(appearance));
              setDirty(false);
            }}
          >
            Undo changes
          </Button>
        )}
        {dirty && problem && (
          <span className={panel.note} role="status">
            {problem}
          </span>
        )}
      </div>
      {guard.dialog}
    </form>
  );
};

/** The columns, links and extras at the bottom of the website. */
export const StoreFooterSection = ({ info }: { info: StoreInfo }) => (
  <StoreAppearanceLoader>{(appearance) => <FooterForm info={info} appearance={appearance} />}</StoreAppearanceLoader>
);