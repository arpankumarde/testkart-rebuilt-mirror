import {eventPrice} from "../helpers/eventPrice";
import React, { useRef, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Users } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import type { BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import type { StoreEvent } from "../endpoints/teacher/events/event_GET.schema";
import { dateToZonedInput, zonedInputToDate } from "../helpers/spinWinRules";
import {
  EVENT_TIME_ZONE,
  eventProblem,
  MAX_EVENT_TITLE,
  MAX_EVENT_VENUE,
  MAX_JOIN_URL,
  storeEventPath,
  type EventDetails,
} from "../helpers/storeEvents";
import { STORE_FILE_FOLDER, STORE_POST_IMAGE_MAX_MB } from "../helpers/storePosts";
import { useRemoveEvent, useSaveEvent, useTeacherEvent, useTeacherEvents } from "../helpers/useTeacherEvents";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import { Button } from "../components/Button";
import { ConsoleConfirmDialog } from "../components/ConsoleConfirmDialog";
import { ImageUploader } from "../components/ImageUploader";
import { Input } from "../components/Input";
import { RadioGroup, RadioGroupItem } from "../components/RadioGroup";
import { Skeleton } from "../components/Skeleton";
import { StorePageEditor } from "../components/StorePageEditor";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill } from "../components/TeacherStatusPill";
import styles from "./teacher.events.$eventId.module.css";

const LIST = "/teacher/events";

/** A date and a time as the browser's inputs hold them, in Indian time. */
type Moment = { date: string; time: string };

type Draft = {
  title: string;
  content: string;
  cover: { url: string; key: string } | null;
  starts: Moment;
  ends: Moment;
  closes: Moment;
  isOnline: boolean;
  joinUrl: string;
  venue: string;
  seats: string;
  paid:boolean;
  fee:string;
};

const momentOf = (date: Date | null | undefined): Moment => {
  const [day = "", time = ""] = dateToZonedInput(date, EVENT_TIME_ZONE).split("T");
  return { date: day, time };
};

const dateOf = ({ date, time }: Moment) => zonedInputToDate(`${date}T${time}`, EVENT_TIME_ZONE);

const draftOf = (event: StoreEvent | null): Draft => ({
  title: event?.title ?? "",
  content: event?.content ?? "",
  cover: event?.coverUrl && event.coverKey ? { url: event.coverUrl, key: event.coverKey } : null,
  starts: momentOf(event?.startsAt),
  ends: momentOf(event?.endsAt),
  closes: momentOf(event?.registrationClosesAt),
  isOnline: event?.isOnline ?? true,
  joinUrl: event?.joinUrl ?? "",
  venue: event?.venue ?? "",
  paid:!!event?.amount,fee:event?.amount?String(event.amount):"",
  seats: event?.capacity ? String(event.capacity) : "",
});

/** The details as they are saved, or what the teacher still has to fill in. */
function detailsOf(draft: Draft): EventDetails | string {
  const startsAt = dateOf(draft.starts);
  if (!startsAt) return "Set the date and time the event starts.";
  const ending = draft.ends.date || draft.ends.time;
  const endsAt = ending ? dateOf(draft.ends) : null;
  if (ending && !endsAt) return "Set both the date and time the event ends, or clear both.";
  const closing = draft.closes.date || draft.closes.time;
  const registrationClosesAt = closing ? dateOf(draft.closes) : null;
  if (closing && !registrationClosesAt) return "Set both the date and time registration closes, or clear both.";
  const seats = draft.seats.trim();
  return {
    title: draft.title.trim(),
    content: draft.content,
    startsAt,
    endsAt,
    registrationClosesAt,
    isOnline: draft.isOnline,
    joinUrl: draft.joinUrl.trim(),
    venue: draft.venue.trim(),
    capacity: seats ? Number(seats) : null,
  };
}

const MomentField = ({
  id,
  label,
  value,
  disabled,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: Moment;
  disabled: boolean;
  hint?: string;
  onChange: (value: Moment) => void;
}) => (
  <fieldset className={styles.moment} disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined}>
    <legend className={styles.label}>{label}</legend>
    <div className={styles.momentInputs}>
      <Input
        type="date"
        aria-label={`${label}, date`}
        value={value.date}
        max="2099-12-31"
        disabled={disabled}
        onChange={(event) => onChange({ ...value, date: event.target.value })}
      />
      <Input
        type="time"
        aria-label={`${label}, time`}
        value={value.time}
        disabled={disabled}
        onChange={(event) => onChange({ ...value, time: event.target.value })}
      />
    </div>
    {hint && (
      <p id={`${id}-hint`} className={styles.hint}>
        {hint}
      </p>
    )}
  </fieldset>
);

const EditEvent = ({ site, event }: { site: BlogSite; event: StoreEvent | null }) => {
  const navigate = useNavigate();
  const save = useSaveEvent();
  const remove = useRemoveEvent();
  const [draft, setDraft] = useState(() => draftOf(event));
  const [initialContent] = useState(draft.content);
  const [seenAt, setSeenAt] = useState(event?.updatedAt ?? null);
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [uploads, setUploads] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const latest = useRef(draft);
  latest.current = draft;

  const published = event?.published ?? false;
  const registrations = event?.registrations ?? 0;
  const busy = save.isPending || remove.isPending || uploads > 0;
  // The first save opens the event at its own address, which would drop anything typed meanwhile.
  const locked = !site.canChange || (!event && save.isPending);
  const guard = useUnsavedChangesGuard(dirty && !remove.isSuccess);

  const change = (part: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...part }));
    setDirty(true);
    setProblem(null);
  };
  const setUploading = (on: boolean) => setUploads((count) => count + (on ? 1 : -1));

  const submit = (publish: boolean) => {
    if (busy) return;
    const sent = draft;
    const amount=eventPrice(sent.paid,sent.fee);
    if(amount===null){setProblem("Enter a registration fee from ₹1 to ₹99,999 with up to two decimal places.");return}
    const details = detailsOf(sent);
    const refusal = typeof details === "string" ? details : eventProblem(details, publish);
    setProblem(refusal);
    if (refusal || typeof details === "string") return;
    save.mutate(
      { ...details, amount, id: event?.id ?? null, coverKey: sent.cover?.key ?? null, published: publish, updatedAt: seenAt },
      {
        onSuccess: ({ event: saved }) => {
          setSeenAt(saved.updatedAt);
          setDirty(latest.current !== sent);
          toast.success(publish ? (published ? "Changes published." : "Event published.") : published ? "Event unpublished." : "Draft saved.");
          if (!event) navigate(`${LIST}/${saved.id}`, { replace: true });
        },
        onError: (error) => setProblem(error.message),
      }
    );
  };

  const removeEvent = () => {
    if (!event) return;
    remove.mutate(event.id, {
      onSuccess: () => {
        toast.success("Event deleted.");
        navigate(LIST);
      },
      onError: (error) => toast.error(error.message),
    });
  };

  return (
    <section className={styles.panel} aria-label="Event">
      <div className={styles.top}>
        <Button size="sm" variant="ghost" onClick={() => guard.leave(LIST)}>
          <ArrowLeft size={16} aria-hidden="true" /> Events
        </Button>
        {event && (
          <div className={styles.topEnd}>
            <TeacherStatusPill status={published ? "live" : "draft"} label={published ? "Published" : "Draft"} />
            <Button size="sm" variant="outline" onClick={() => guard.leave(`${LIST}/${event.id}/registrations`)}>
              <Users size={14} aria-hidden="true" /> Registrations ({registrations})
            </Button>
          </div>
        )}
      </div>

      {!site.canChange && (
        <p className={styles.notice} role="status">
          {site.state === "suspended"
            ? "Your website is suspended, so this event cannot be changed."
            : "Your plan does not include a website right now. You can still unpublish or delete this event."}
        </p>
      )}

      <div className={styles.field}>
        <label className={styles.label} htmlFor="event-title">
          Title
        </label>
        <Input
          id="event-title"
          value={draft.title}
          maxLength={MAX_EVENT_TITLE}
          placeholder="Free SSC CGL strategy session"
          disabled={locked}
          onChange={(change_) => change({ title: change_.target.value })}
        />
      </div>

      <div className={styles.field}>
        <span className={styles.label}>Thumbnail (optional)</span>
        {locked ? (
          draft.cover ? (
            <img src={draft.cover.url} alt="" className={styles.cover} />
          ) : (
            <p className={styles.hint}>No thumbnail.</p>
          )
        ) : (
          <div className={styles.cover}>
            <ImageUploader
              folder={STORE_FILE_FOLDER}
              maxSizeInMB={STORE_POST_IMAGE_MAX_MB}
              label="Add a thumbnail"
              actions="toolbar"
              currentImageUrl={draft.cover?.url}
              onUploadStart={() => setUploading(true)}
              onSuccess={({ url, fileId }) => {
                change({ cover: url ? { url, key: fileId } : null });
                if (url) setUploading(false);
              }}
              onError={() => setUploading(false)}
            />
          </div>
        )}
        <p className={styles.hint}>A wide picture works best, such as 1280 by 720 pixels.</p>
      </div>

      <div className={styles.moments}>
        <MomentField
          id="event-starts"
          label="Starts"
          value={draft.starts}
          disabled={locked}
          onChange={(starts) =>
            // An end date on the same day as the start moves with it.
            change(draft.ends.date && draft.ends.date === draft.starts.date ? { starts, ends: { ...draft.ends, date: starts.date } } : { starts })
          }
        />
        <MomentField
          id="event-ends"
          label="Ends (optional)"
          value={draft.ends}
          disabled={locked}
          hint="Left blank, the event runs until midnight that day."
          onChange={(ends) =>
            // Most events end the day they start, so entering only a time fills in that day.
            change({ ends: ends.time && ends.time !== draft.ends.time && !ends.date ? { ...ends, date: draft.starts.date } : ends })
          }
        />
      </div>
      <p className={styles.hint}>All times are Indian time (IST).</p>

      <fieldset className={styles.field} disabled={locked}>
        <legend className={styles.label}>Registration</legend>
        <RadioGroup className={styles.options} value={draft.paid?"paid":"free"} disabled={locked}
          onValueChange={v=>change({paid:v==="paid"})} aria-label="Registration fee">
          <label className={styles.option} htmlFor="event-free"><RadioGroupItem id="event-free" value="free"/> Free</label>
          <label className={styles.option} htmlFor="event-paid"><RadioGroupItem id="event-paid" value="paid"/> Paid</label>
        </RadioGroup>
        {draft.paid&&<>
          <label className={styles.label} htmlFor="event-fee">Fee per student (₹)</label>
          <Input id="event-fee" inputMode="decimal" placeholder="e.g. 499" value={draft.fee} disabled={locked} onChange={e=>change({fee:e.target.value})}/>
          <p className={styles.hint}>Students sign in and pay through PayU to confirm a seat. Your website fee applies. Existing registrations keep their original price.</p>
        </>}
      </fieldset>

      <fieldset className={styles.field} disabled={locked}>
        <legend className={styles.label}>Where it is held</legend>
        <RadioGroup
          className={styles.options}
          value={draft.isOnline ? "online" : "venue"}
          onValueChange={(value) => change({ isOnline: value === "online" })}
          disabled={locked}
          aria-label="Where it is held"
        >
          <label className={styles.option} htmlFor="event-online">
            <RadioGroupItem id="event-online" value="online" /> Online
          </label>
          <label className={styles.option} htmlFor="event-in-person">
            <RadioGroupItem id="event-in-person" value="venue" /> In person
          </label>
        </RadioGroup>
      </fieldset>

      {draft.isOnline ? (
        <div className={styles.field}>
          <label className={styles.label} htmlFor="event-link">
            Joining link (optional)
          </label>
          <Input
            id="event-link"
            inputMode="url"
            value={draft.joinUrl}
            maxLength={MAX_JOIN_URL}
            placeholder="https://meet.google.com/abc-defg-hij"
            disabled={locked}
            aria-describedby="event-link-hint"
            onChange={(change_) => change({ joinUrl: change_.target.value })}
          />
          <p id="event-link-hint" className={styles.hint}>
            Only students who registered see this, on the event's page. You can add it later.
          </p>
        </div>
      ) : (
        <div className={styles.field}>
          <label className={styles.label} htmlFor="event-venue">
            Venue
          </label>
          <Input
            id="event-venue"
            value={draft.venue}
            maxLength={MAX_EVENT_VENUE}
            placeholder="Hall 2, Gandhi Maidan Road, Patna"
            disabled={locked}
            onChange={(change_) => change({ venue: change_.target.value })}
          />
        </div>
      )}

      <div className={styles.field}>
        <span id="event-text" className={styles.label}>
          About the event
        </span>
        <StorePageEditor
          article
          initialContent={initialContent}
          labelledBy="event-text"
          disabled={locked}
          onChange={(content) => change({ content })}
          onUploadingChange={setUploading}
        />
      </div>

      <div className={styles.moments}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="event-seats">
            Seats (optional)
          </label>
          <Input
            id="event-seats"
            inputMode="numeric"
            value={draft.seats}
            maxLength={6}
            placeholder="No limit"
            disabled={locked}
            aria-describedby="event-seats-hint"
            onChange={(change_) => change({ seats: change_.target.value.replace(/\D/g, "") })}
          />
          <p id="event-seats-hint" className={styles.hint}>
            Registration stops when every seat is taken.
          </p>
        </div>
        <MomentField
          id="event-closes"
          label="Registration closes (optional)"
          value={draft.closes}
          disabled={locked}
          hint="Left blank, it closes when the event starts."
          onChange={(closes) => change({ closes })}
        />
      </div>

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}

      <div className={styles.actions}>
        {site.canChange && (
          <Button onClick={() => submit(true)} disabled={busy || (published && !dirty)}>
            {save.isPending ? "Saving..." : published ? "Publish changes" : "Publish"}
          </Button>
        )}
        {site.canChange && !published && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy || (event !== null && !dirty)}>
            Save draft
          </Button>
        )}
        {published && site.state !== "suspended" && (
          <Button variant="outline" onClick={() => submit(false)} disabled={busy}>
            Unpublish
          </Button>
        )}
        {event?.formId && published && site.url && <Button variant="outline" onClick={async()=>{
          const url=site.url+"/forms/"+event.formId;
          try{await navigator.clipboard.writeText(url);toast.success("Registration link copied.")}catch{window.prompt("Copy registration link",url)}
        }}>Copy payment link</Button>}
        {event && published && site.url && (
          <Button asChild variant="ghost">
            <a href={`${site.url}${storeEventPath(event.slug)}`} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Open event
            </a>
          </Button>
        )}
        {event && site.state !== "suspended" && (
          <Button variant="ghost" onClick={() => setConfirmRemove(true)} disabled={busy}>
            Delete event
          </Button>
        )}
      </div>

      <ConsoleConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        tone="destructive"
        title="Delete this event?"
        description={
          registrations > 0
            ? `The event is deleted together with the details of ${registrations === 1 ? "the student" : `all ${registrations} students`} who registered. This cannot be undone. Download the list first if you need it.`
            : `The event is deleted and cannot be brought back.${published ? " It also comes off your website." : ""}`
        }
        confirmLabel="Delete event"
        pendingLabel="Deleting..."
        cancelLabel="Keep event"
        isPending={remove.isPending}
        onConfirm={removeEvent}
      />
      {guard.dialog}
    </section>
  );
};

const TeacherEventPage: React.FC = () => {
  const { eventId = "" } = useParams<{ eventId: string }>();
  const isNew = eventId === "new";
  const id = z.string().uuid().safeParse(eventId).success ? eventId : null;
  const events = useTeacherEvents();
  const saved = useTeacherEvent(id);
  const site = isNew ? events.data?.site : saved.data?.site;
  const error = isNew ? events.error : id === null ? new Error("This event does not exist.") : saved.error;

  return (
    <>
      <Helmet>
        <title>{`${saved.data?.event.title ?? "New event"} - Events - TeachApp - Testkart`}</title>
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title={isNew ? "New event" : "Edit event"} />
        {site && (isNew ? site.canChange : saved.data) ? (
          <EditEvent key={eventId} site={site} event={saved.data?.event ?? null} />
        ) : site || error ? (
          <section className={styles.panel} role="alert">
            <p className={styles.hint}>{error?.message ?? "You need a website on your plan before you can add an event."}</p>
            <div className={styles.actions}>
              <Button asChild size="sm" variant="outline">
                <Link to={LIST}>Back to Events</Link>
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

export default TeacherEventPage;