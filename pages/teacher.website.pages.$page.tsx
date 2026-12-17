import React, { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { StoreInfo, StorePageInfo } from "../endpoints/teacher/store/info_GET.schema";
import { useAuth } from "../helpers/useAuth";
import { useRemoveStorePage, useSaveStorePage, useStoreInfo } from "../helpers/useTeacherStore";
import {
  fillStorePage,
  hasPageText,
  isFixedStorePage,
  listInWords,
  missingForPublishing,
  placeholdersLeft,
  storePagePath,
} from "../helpers/storePages";
import { STORE_PAGE_TEMPLATES } from "../helpers/storePageTemplates";
import { trackerTextProblem, withTrackerText } from "../helpers/storeTracking";
import { Button } from "../components/Button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/Dialog";
import { Input } from "../components/Input";
import { Skeleton } from "../components/Skeleton";
import { StorePageEditor } from "../components/StorePageEditor";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill } from "../components/TeacherStatusPill";
import styles from "./teacher.website.pages.$page.module.css";

const LIST = "/teacher/website";

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

/** Saved text, or the template for a fixed page that was never saved, with every known detail filled in. */
const startingContent = (info: StoreInfo, page: StorePageInfo | null) => {
  if (page?.published && page.content !== null) return page.content;
  const text = page?.content ?? (page && isFixedStorePage(page.kind) ? STORE_PAGE_TEMPLATES[page.kind] : "");
  const filled = fillStorePage(text, info.contact, info.storeName);
  return page?.kind === "privacy" ? withTrackerText(filled, info.tracking) : filled;
};

const EditPage = ({ info, page }: { info: StoreInfo; page: StorePageInfo | null }) => {
  const navigate = useNavigate();
  const save = useSaveStorePage();
  const remove = useRemoveStorePage();
  const [title, setTitle] = useState(page?.title ?? "");
  const [initial, setInitial] = useState(() => startingContent(info, page));
  const [content, setContent] = useState(initial);
  const [editorKey, setEditorKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const latest = useRef({ title, content });
  latest.current = { title, content };

  const fixed = page !== null && isFixedStorePage(page.kind);
  const published = page?.published ?? false;
  const busy = save.isPending || remove.isPending;
  const missing = missingForPublishing(info.contact);
  const left = placeholdersLeft(content);
  const blocked = !info.contactSaved
    ? "Save your contact details on My website before you publish."
    : missing.length > 0
      ? `Add ${listInWords(missing)} to your contact details on My website before you publish.`
      : left.length > 0
        ? `Replace ${listInWords(left)} in the text before you publish.`
        : null;
  const trackerProblem = page?.kind === "privacy" ? trackerTextProblem(content, info.tracking) : null;
  const trackerText = trackerProblem ? withTrackerText(content, info.tracking) : content;
  const empty = !hasPageText(content) || (!fixed && !title.trim());

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const submit = (publish: boolean) => {
    if (busy) return;
    const sent = { title, content };
    save.mutate(
      { kind: page?.kind ?? null, title: sent.title.trim(), content: sent.content, published: publish },
      {
        onSuccess: ({ kind }) => {
          setDirty(latest.current.title !== sent.title || latest.current.content !== sent.content);
          toast.success(publish ? (published ? "Changes published." : "Page published.") : published ? "Page unpublished." : "Draft saved.");
          if (!page) navigate(`${LIST}/pages/${kind}`, { replace: true });
        },
        onError: (error) => toast.error(errorText(error)),
      }
    );
  };

  const updateTrackerText = () => {
    setInitial(trackerText);
    setContent(trackerText);
    setEditorKey((key) => key + 1);
    setDirty(true);
  };

  const removePage = () => {
    if (!page) return;
    remove.mutate(page.kind, {
      onSuccess: (next) => {
        setConfirmRemove(false);
        setDirty(false);
        if (!fixed) {
          toast.success("Page deleted.");
          navigate(LIST);
          return;
        }
        const fresh = startingContent(next, next.pages.find((item) => item.kind === page.kind) ?? null);
        setInitial(fresh);
        setContent(fresh);
        setEditorKey((key) => key + 1);
        toast.success("The page is back to our template.");
      },
      onError: (error) => toast.error(errorText(error)),
    });
  };

  const goBack = () => {
    if (dirty && !window.confirm("Leave without saving your changes?")) return;
    navigate(LIST);
  };

  return (
    <section className={styles.panel} aria-labelledby="store-page-title">
      <div className={styles.top}>
        <Button size="sm" variant="ghost" onClick={goBack}>
          <ArrowLeft size={16} aria-hidden="true" /> My website
        </Button>
        {page && <TeacherStatusPill status={published ? "live" : "draft"} label={published ? "Published" : "Draft"} />}
      </div>

      {fixed ? (
        <h2 id="store-page-title" className={styles.title}>
          {page.title}
        </h2>
      ) : (
        <div className={styles.field}>
          <label id="store-page-title" className={styles.label} htmlFor="store-page-name">
            Title
          </label>
          <Input
            id="store-page-name"
            value={title}
            maxLength={80}
            placeholder="Delivery policy"
            disabled={!info.canChange}
            onChange={(event) => {
              setTitle(event.target.value);
              setDirty(true);
            }}
          />
        </div>
      )}

      {info.canChange && trackerProblem && !empty && (
        <div className={styles.notice} role="status">
          <p className={styles.noticeText}>
            {trackerProblem} {trackerText === content && "Add it to the text below."}
          </p>
          {trackerText !== content && (
            <Button size="sm" variant="outline" onClick={updateTrackerText}>
              Update the text
            </Button>
          )}
        </div>
      )}

      <StorePageEditor
        key={editorKey}
        initialContent={initial}
        labelledBy="store-page-title"
        // The first save opens the page at its own address, which would drop anything typed meanwhile.
        disabled={!info.canChange || (!page && save.isPending)}
        onChange={(html) => {
          setContent(html);
          setDirty(true);
        }}
      />

      {info.canChange && blocked && !empty && (
        <p className={styles.notice} role="status">
          {blocked}
        </p>
      )}

      <div className={styles.actions}>
        {info.canChange && (
          <Button onClick={() => submit(true)} disabled={busy || empty || blocked !== null || (published && !dirty)}>
            {save.isPending ? "Saving..." : published ? "Publish changes" : "Publish"}
          </Button>
        )}
        {info.canChange && !published && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy || (!fixed && !title.trim())}>
            Save draft
          </Button>
        )}
        {published && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy}>
            Unpublish
          </Button>
        )}
        {published && info.url && (
          <Button asChild variant="ghost">
            <a href={`${info.url}${storePagePath(page!.kind)}`} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open page
            </a>
          </Button>
        )}
        {page && page.content !== null && (
          <Button variant="ghost" onClick={() => setConfirmRemove(true)} disabled={busy}>
            {fixed ? "Start again from our template" : "Delete page"}
          </Button>
        )}
      </div>

      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{fixed ? "Start again from our template?" : `Delete ${page?.title}?`}</DialogTitle>
            <DialogDescription>
              Your text is deleted and cannot be brought back.
              {published && " The page also comes off your website."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Keep my text
            </Button>
            <Button variant="destructive" onClick={removePage} disabled={busy}>
              {remove.isPending ? "Deleting..." : fixed ? "Start again" : "Delete page"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

const TeacherWebsiteLegalPage: React.FC = () => {
  const { page: kind = "" } = useParams<{ page: string }>();
  const { authState } = useAuth();
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole !== "manager";
  const { data, error, refetch, isFetching } = useStoreInfo(isOwner);
  const page = data?.pages.find((item) => item.kind === kind) ?? null;
  const heading = kind === "new" ? "New page" : "Legal page";

  return (
    <>
      <Helmet>
        <title>{`${page?.title ?? heading} - My website - Testkart`}</title>
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title={heading} />
        {authState.type === "authenticated" && !isOwner ? (
          <section className={styles.panel}>
            <p className={styles.text}>Only the account owner can manage the website.</p>
          </section>
        ) : data && (page || (kind === "new" && data.canChange)) ? (
          <EditPage key={kind} info={data} page={page} />
        ) : data ? (
          <section className={styles.panel}>
            <p className={styles.text}>{kind === "new" ? "Your plan does not include a website right now." : "This page does not exist."}</p>
            <div className={styles.actions}>
              <Button asChild size="sm" variant="outline">
                <Link to={LIST}>Back to My website</Link>
              </Button>
            </div>
          </section>
        ) : error ? (
          <section className={styles.panel} role="alert">
            <p className={styles.text}>{errorText(error)}</p>
            <div className={styles.actions}>
              <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
                Try again
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link to={LIST}>Back to My website</Link>
              </Button>
            </div>
          </section>
        ) : (
          <div className={styles.panel} aria-busy="true">
            <Skeleton style={{ height: "2rem", width: "40%" }} />
            <Skeleton style={{ height: "24rem", width: "100%" }} />
          </div>
        )}
      </div>
    </>
  );
};

export default TeacherWebsiteLegalPage;
