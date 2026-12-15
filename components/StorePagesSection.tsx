import React from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Plus } from "lucide-react";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import { isFixedStorePage, listInWords, MAX_OWN_PAGES, missingForPublishing, storePagePath } from "../helpers/storePages";
import { Button } from "./Button";
import { TeacherStatusPill } from "./TeacherStatusPill";
import panel from "./StoreDomainSection.module.css";
import styles from "./StorePagesSection.module.css";

/** The website's legal pages, each with its state and a way in to edit it. */
export const StorePagesSection = ({ info }: { info: StoreInfo }) => {
  const missing = missingForPublishing(info.contact);
  const own = info.pages.filter((page) => !isFixedStorePage(page.kind)).length;
  const ready = info.contactSaved && missing.length === 0;

  return (
    <section className={panel.panel} aria-labelledby="store-pages-title">
      <h2 id="store-pages-title" className={panel.title}>
        Legal pages
      </h2>
      <p className={panel.text}>
        Terms, privacy and refunds start from our template with your contact details filled in. Read them before you publish: they
        are your promises to students, and our template is not legal advice. Published pages are linked at the bottom of your website.
      </p>
      {!ready && (
        <p className={styles.notice}>
          {missing.length > 0
            ? `To publish, first add ${listInWords(missing)} in Contact details.`
            : "To publish, first save your contact details."}
        </p>
      )}
      <ul className={styles.list}>
        {info.pages.map((page) => (
          <li key={page.kind} className={styles.row}>
            <div className={styles.name}>
              <span className={panel.settingName}>{page.title}</span>
              <TeacherStatusPill
                status={page.published ? "live" : "draft"}
                label={page.published ? "Published" : page.content === null ? "Not started" : "Draft"}
              />
            </div>
            <div className={panel.actions}>
              {page.published && info.url && (
                <Button asChild size="sm" variant="ghost">
                  <a href={`${info.url}${storePagePath(page.kind)}`} target="_blank" rel="noreferrer" aria-label={`Open ${page.title}`}>
                    <ExternalLink size={14} aria-hidden="true" /> Open
                  </a>
                </Button>
              )}
              <Button asChild size="sm" variant="outline">
                <Link to={`/teacher/website/pages/${page.kind}`} aria-label={`${page.content === null ? "Start" : "Edit"} ${page.title}`}>
                  {page.content === null ? "Start" : "Edit"}
                </Link>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {info.canChange && (
        <div className={panel.actions}>
          {own < MAX_OWN_PAGES ? (
            <Button asChild size="sm" variant="outline">
              <Link to="/teacher/website/pages/new">
                <Plus size={14} aria-hidden="true" /> Add another page
              </Link>
            </Button>
          ) : (
            <span className={panel.note}>You have added all {MAX_OWN_PAGES} pages of your own. Delete one to add another.</span>
          )}
        </div>
      )}
    </section>
  );
};
