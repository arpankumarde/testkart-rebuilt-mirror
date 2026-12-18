import React, { useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { Link } from "react-router-dom";
import { CalendarDays, ExternalLink, Globe, MapPin, Plus, Users, Video } from "lucide-react";
import type { BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import type { StoreEventSummary } from "../endpoints/teacher/events/list_GET.schema";
import { eventEndsAt, formatEventTime, storeEventPath } from "../helpers/storeEvents";
import { useAuth } from "../helpers/useAuth";
import { useTeacherEvents } from "../helpers/useTeacherEvents";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { TeacherListEmpty } from "../components/TeacherListEmpty";
import { TeacherListToolbar } from "../components/TeacherListToolbar";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import { TeacherStatusPill } from "../components/TeacherStatusPill";
import styles from "./teacher.events.module.css";

type Tab = "upcoming" | "past";

const NOTICES: Partial<Record<BlogSite["state"], string>> = {
  off: "Your website is switched off, so students cannot see or join these events. Switch it on in Overview.",
  plan_ended:
    "Your plan does not include a website any more, so students cannot see these events. They are kept with their registrations, and you can still unpublish or delete them.",
  suspended: "Your website is suspended, so its events cannot be seen or changed. Contact support to sort it out.",
};

const NewEventButton = () => (
  <Button asChild>
    <Link to="/teacher/events/new">
      <Plus size={16} aria-hidden="true" /> New event
    </Link>
  </Button>
);

const NoWebsite = ({ site, isOwner }: { site: BlogSite; isOwner: boolean }) => (
  <TeacherListEmpty
    icon={<Globe size={24} />}
    title={site.eligible ? "Create your website first" : "Events on your own website"}
    description={
      site.eligible
        ? isOwner
          ? "Students find and join your events on your own website. Choose its name, then come back to add one."
          : "Events are shown on the academy's own website. Ask the account owner to create it in TeachApp."
        : "Hold seminars, workshops and live sessions, and take registrations on a website under your own name. The website is included with the Business plan."
    }
  >
    {isOwner && (
      <Button asChild>
        <Link to={site.eligible ? "/teacher/website" : "/teacher/subscription"}>{site.eligible ? "Create website" : "Explore Business plan"}</Link>
      </Button>
    )}
  </TeacherListEmpty>
);

const registeredText = ({ registrations, capacity }: StoreEventSummary) =>
  capacity === null ? `${registrations} registered` : `${registrations} of ${capacity} seats taken`;

const EventRow = ({ event, site }: { event: StoreEventSummary; site: BlogSite }) => (
  <li className={styles.row}>
    {event.coverUrl ? (
      <img src={event.coverUrl} alt="" className={styles.cover} loading="lazy" />
    ) : (
      <span className={styles.cover} aria-hidden="true">
        <CalendarDays size={20} />
      </span>
    )}
    <div className={styles.text}>
      <Link to={`/teacher/events/${event.id}`} className={styles.title}>
        {event.title}
      </Link>
      <div className={styles.meta}>
        <TeacherStatusPill status={event.published ? "live" : "draft"} label={event.published ? "Published" : "Draft"} />
        <span>{formatEventTime(event.startsAt)}</span>
        <span className={styles.place}>
          {event.isOnline ? <Video size={14} aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
          {event.isOnline ? "Online" : event.venue || "Venue not added"}
        </span>
        <span>{event.amount?"₹"+event.amount.toLocaleString("en-IN"):"Free"} · {registeredText(event)}</span>
      </div>
    </div>
    <div className={styles.actions}>
      {event.published && event.formId && site.url && <Button variant="outline" size="sm" asChild><a href={site.url+"/forms/"+event.formId} target="_blank" rel="noreferrer">Paid registration</a></Button>}
      {event.published && site.url && (
        <Button asChild size="sm" variant="ghost">
          <a href={`${site.url}${storeEventPath(event.slug)}`} target="_blank" rel="noreferrer" aria-label={`Open ${event.title}`}>
            <ExternalLink size={14} aria-hidden="true" /> Open
          </a>
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <Link to={`/teacher/events/${event.id}/registrations`} aria-label={`Registrations for ${event.title}`}>
          <Users size={14} aria-hidden="true" /> Registrations
        </Link>
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link to={`/teacher/events/${event.id}`} aria-label={`Edit ${event.title}`}>
          Edit
        </Link>
      </Button>
    </div>
  </li>
);

const EventList = ({ events, site }: { events: StoreEventSummary[]; site: BlogSite }) => {
  const byTime = useMemo(() => {
    const now = new Date();
    return {
      // The list arrives latest first; what comes next matters most here.
      upcoming: events.filter((event) => eventEndsAt(event) > now).reverse(),
      past: events.filter((event) => eventEndsAt(event) <= now),
    };
  }, [events]);
  const [tab, setTab] = useState<Tab>(byTime.upcoming.length > 0 ? "upcoming" : "past");
  const shown = byTime[tab];

  return (
    <>
      <TeacherListToolbar
        tabs={[
          { value: "upcoming", label: "Upcoming", count: byTime.upcoming.length },
          { value: "past", label: "Past", count: byTime.past.length },
        ]}
        value={tab}
        onValueChange={(value) => setTab(value as Tab)}
        tabsLabel="Events by date"
        panelId="teacher-events"
      />
      <div id="teacher-events" role="tabpanel" aria-labelledby={`teacher-events-tab-${tab}`}>
        {shown.length > 0 ? (
          <ul className={styles.list}>
            {shown.map((event) => (
              <EventRow key={event.id} event={event} site={site} />
            ))}
          </ul>
        ) : (
          <TeacherListEmpty
            icon={<CalendarDays size={24} />}
            title={tab === "upcoming" ? "No upcoming events" : "No past events"}
            description={tab === "upcoming" ? "Add your next seminar, workshop or live session." : "Events move here once they end."}
          />
        )}
      </div>
    </>
  );
};

const TeacherEventsPage: React.FC = () => {
  const { authState } = useAuth();
  const isOwner = authState.type === "authenticated" && authState.user.teacherRole !== "manager";
  const { data, error, refetch, isFetching } = useTeacherEvents();
  const notice = data && NOTICES[data.site.state];

  return (
    <>
      <Helmet>
        <title>Events - TeachApp - Testkart</title>
        <meta name="description" content="Hold events for the students of your own website." />
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title="Events" description="Students see and register for these events on your own website, not on Testkart.">
          {data && data.site.canChange && data.events.length > 0 && <NewEventButton />}
        </TeacherPageHeader>

        {data ? (
          data.site.state === "none" ? (
            <NoWebsite site={data.site} isOwner={isOwner} />
          ) : (
            <>
              {notice && (
                <p className={styles.notice} role="status">
                  {notice}
                </p>
              )}
              {data.events.length > 0 ? (
                <EventList events={data.events} site={data.site} />
              ) : (
                <TeacherListEmpty
                  icon={<CalendarDays size={24} />}
                  title="No events yet"
                  description="A seminar, a workshop or a doubt session, online or in person. Your website's menu shows an Events link whenever you have one coming up."
                >
                  {data.site.canChange && <NewEventButton />}
                </TeacherListEmpty>
              )}
            </>
          )
        ) : error ? (
          <TeacherListEmpty tone="error" title="Your events did not load" description={error.message}>
            <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
              Try again
            </Button>
          </TeacherListEmpty>
        ) : (
          <div className={styles.list} aria-busy="true">
            {[0, 1, 2].map((row) => (
              <div key={row} className={styles.row}>
                <Skeleton style={{ height: "3.5rem", width: "100%" }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default TeacherEventsPage;