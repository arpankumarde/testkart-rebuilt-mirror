import React, { useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Users } from "lucide-react";
import { z } from "zod";
import type { EventRegistration } from "../endpoints/teacher/events/registrations_GET.schema";
import { formatEventTime } from "../helpers/storeEvents";
import { downloadCsv } from "../helpers/teacherPerformanceFormat";
import { useTeacherEventRegistrations } from "../helpers/useTeacherEvents";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { TeacherListEmpty } from "../components/TeacherListEmpty";
import { TeacherListPagination } from "../components/TeacherListPagination";
import { TeacherListToolbar } from "../components/TeacherListToolbar";
import { TeacherPageHeader } from "../components/TeacherPageHeader";
import styles from "./teacher.events.$eventId.registrations.module.css";

const LIST = "/teacher/events";
const PAGE_SIZE = 50;

const matches = (registration: EventRegistration, search: string) =>
  [registration.name, registration.email, registration.phone].some((value) => value.toLowerCase().includes(search));

const Email = ({ email }: { email: string }) => (
  <a className={styles.contact} href={`mailto:${email}`}>
    {email}
  </a>
);

const Phone = ({ phone }: { phone: string }) => (
  <a className={styles.contact} href={`tel:${phone}`}>
    {phone}
  </a>
);

const Registrations = ({ registrations }: { registrations: EventRegistration[] }) => {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const found = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    return wanted ? registrations.filter((registration) => matches(registration, wanted)) : registrations;
  }, [registrations, search]);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const shown = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <TeacherListToolbar
        search={{
          value: search,
          onChange: (value) => {
            setSearch(value);
            setPage(1);
          },
          placeholder: "Name, email or phone",
          label: "Search registrations",
        }}
      />
      {shown.length > 0 ? (
        <>
          <div className={styles.panel}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Registered</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((registration) => (
                  <tr key={registration.id}>
                    <td className={styles.name}>{registration.name}<small style={{display:"block"}}>{registration.amount?"Paid ₹"+registration.amount+" · #"+registration.orderId:"Free"}</small></td>
                    <td>
                      <Email email={registration.email} />
                    </td>
                    <td>
                      <Phone phone={registration.phone} />
                    </td>
                    <td className={styles.time}>{formatEventTime(registration.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={styles.cards}>
            {shown.map((registration) => (
              <li key={registration.id} className={styles.card}>
                <span className={styles.name}>{registration.name}<small style={{display:"block"}}>{registration.amount?"Paid ₹"+registration.amount+" · #"+registration.orderId:"Free"}</small></span>
                <Email email={registration.email} />
                <Phone phone={registration.phone} />
                <span className={styles.time}>{formatEventTime(registration.createdAt)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <TeacherListEmpty icon={<Users size={24} />} title="Nobody matches this search" description="Check the spelling, or search by phone number." />
      )}
      {pages > 1 && <TeacherListPagination page={page} totalPages={pages} onPageChange={setPage} />}
    </>
  );
};

const TeacherEventRegistrationsPage: React.FC = () => {
  const { eventId = "" } = useParams<{ eventId: string }>();
  const id = z.string().uuid().safeParse(eventId).success ? eventId : null;
  const query = useTeacherEventRegistrations(id);
  const { data, refetch, isFetching } = query;
  const error = id === null ? new Error("This event does not exist.") : query.error;
  const count = data?.registrations.length ?? 0;

  const download = () => {
    if (!data) return;
    downloadCsv(
      `${data.event.slug}-registrations`,
      data.registrations.map((registration) => ({
        Name: registration.name,
        Payment: registration.amount?"Paid":"Free",
        "Fee (INR)":String(registration.amount||0),
        "Order ID":String(registration.orderId||""),
        Email: registration.email,
        Phone: registration.phone,
        "Registered at (IST)": formatEventTime(registration.createdAt),
      })),
      true
    );
  };

  return (
    <>
      <Helmet>
        <title>{`Registrations${data ? ` for ${data.event.title}` : ""} - TeachApp - Testkart`}</title>
      </Helmet>
      <div className={styles.page}>
        <div className={styles.back}>
          <Button asChild size="sm" variant="ghost">
            <Link to={LIST}>
              <ArrowLeft size={16} aria-hidden="true" /> Events
            </Link>
          </Button>
          {data && (
            <Button asChild size="sm" variant="ghost">
              <Link to={`${LIST}/${data.event.id}`}>Edit event</Link>
            </Button>
          )}
        </div>
        <TeacherPageHeader
          title={data ? data.event.title : "Registrations"}
          description={
            data
              ? `${formatEventTime(data.event.startsAt)}. ${data.event.capacity === null ? `${count} registered` : `${count} of ${data.event.capacity} seats taken`}.`
              : undefined
          }
        >
          {count > 0 && (
            <Button variant="outline" onClick={download}>
              <Download size={16} aria-hidden="true" /> Download CSV
            </Button>
          )}
        </TeacherPageHeader>
        {data?.review?.map(r=><p key={r.orderId} role="alert"><strong>Payment needs review</strong> · {r.name} · Order #{r.orderId} · ₹{r.amount}. Payment succeeded without a new seat. Check for a duplicate payment or a full event before confirming or refunding.</p>)}

        {data ? (
          count > 0 ? (
            <Registrations registrations={data.registrations} />
          ) : (
            <TeacherListEmpty
              icon={<Users size={24} />}
              title="No registrations yet"
              description={
                data.event.published
                  ? "The name, email and phone number of each student who registers on your website appear here."
                  : "Publish this event so students can register on your website."
              }
            />
          )
        ) : error ? (
          <TeacherListEmpty tone="error" title="The registrations did not load" description={error.message}>
            {id !== null && (
              <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
                Try again
              </Button>
            )}
          </TeacherListEmpty>
        ) : (
          <Skeleton style={{ height: "14rem", width: "100%" }} />
        )}
      </div>
    </>
  );
};

export default TeacherEventRegistrationsPage;