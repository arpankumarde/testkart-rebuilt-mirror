import React, { useId, useState } from "react";
import { toast } from "sonner";
import type { StoreAppearanceInfo } from "../endpoints/teacher/store/appearance_GET.schema";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { arrangeLinks, browseDestinations, isLinkShown, isOwnLink, toSavedLinks, type StoreNav } from "../helpers/storeAppearance";
import { useSaveStoreAppearance } from "../helpers/useTeacherStore";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { Button } from "./Button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./Select";
import { StoreAppearanceLoader } from "./StoreAppearanceLoader";
import { StoreHeaderPreview } from "./StoreFramePreview";
import { linksProblem, StoreLinksEditor } from "./StoreLinksEditor";
import panel from "./StoreDomainSection.module.css";

const HOME = "home";

const NavigationForm = ({ info, appearance }: { info: StoreInfo; appearance: StoreAppearanceInfo }) => {
  const id = useId();
  const destinations = browseDestinations(appearance.contents);
  const startOf = (nav: StoreNav | null) => ({ links: arrangeLinks(destinations, nav?.items), home: nav?.home ?? HOME });
  const [form, setForm] = useState(() => startOf(appearance.nav));
  const [dirty, setDirty] = useState(false);
  const save = useSaveStoreAppearance();
  const guard = useUnsavedChangesGuard(dirty);
  const locked = !info.canChange || save.isPending;
  const problem = linksProblem(form.links);

  const change = (part: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...part }));
    setDirty(true);
  };

  const pages = form.links.filter((link) => !isOwnLink(link.id) && link.id !== HOME);
  const home = pages.find((link) => link.id === form.home);
  const homeEmpty = home !== undefined && !home.hasContent && !(home.show === "always" && isLinkShown(home));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (locked || !dirty || problem) return;
    save.mutate(
      { nav: { items: toSavedLinks(form.links), home: home ? home.id : null } },
      {
        onSuccess: (next) => {
          setForm({ links: arrangeLinks(browseDestinations(next.contents), next.nav?.items), home: next.nav?.home ?? HOME });
          setDirty(false);
          toast.success("Menu saved.");
        },
        onError: (error) => toast.error(error.message),
      }
    );
  };

  return (
    <form className={panel.panel} aria-label="Header and navigation" onSubmit={submit}>
      <p className={panel.text}>
        Drag the links into the order you want, rename them, or switch them off. A link to an empty page stays hidden until there is something on it.
      </p>
      <StoreHeaderPreview name={info.storeName} links={form.links} />
      <StoreLinksEditor label="Menu links" links={form.links} disabled={locked} onChange={(links) => change({ links })} />
      <div className={panel.form}>
        <label className={panel.label} htmlFor={`${id}-home`}>
          Your website opens on
        </label>
        <Select value={home ? home.id : HOME} disabled={locked} onValueChange={(next) => change({ home: next })}>
          <SelectTrigger id={`${id}-home`} style={{ maxWidth: "20rem" }} aria-describedby={`${id}-home-text`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={HOME}>Home page</SelectItem>
            {pages.map((link) => (
              <SelectItem key={link.id} value={link.id}>
                {link.label || link.usualLabel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span id={`${id}-home-text`} className={panel.note}>
          {homeEmpty
            ? "This page is empty right now, so visitors see your home page until it has content."
            : home
              ? "Visitors who open your website's address go straight to this page instead of the home page."
              : "The home page shows your banners, products and latest posts."}
        </span>
      </div>
      <div className={panel.actions}>
        <Button type="submit" disabled={locked || !dirty || problem !== null}>
          {save.isPending ? "Saving..." : "Save menu"}
        </Button>
        {dirty && !save.isPending && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setForm(startOf(appearance.nav));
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

/** The website's menu, and the page it opens on. */
export const StoreNavigationSection = ({ info }: { info: StoreInfo }) => (
  <StoreAppearanceLoader>{(appearance) => <NavigationForm info={info} appearance={appearance} />}</StoreAppearanceLoader>
);