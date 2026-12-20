import { defineScreens, pending } from "@floot/examples";
import type { OutputType as Session } from "../endpoints/auth/session_GET.schema";
import type { OutputType as Events, StoreEventSummary } from "../endpoints/teacher/events/list_GET.schema";
import type { StoreEvent } from "../endpoints/teacher/events/event_GET.schema";
import type { OutputType as Registrations } from "../endpoints/teacher/events/registrations_GET.schema";

const session: Session = {
  user: {
    id: 1001,
    email: "teacher@example.com",
    displayName: "Example Academy",
    avatarUrl: null,
    role: "teacher",
    teacherRole: "owner",
    mobileNumber: "9000000000",
    mobileVerified: true,
    emailVerified: true,
    onboardingCompleted: true,
    currentOccupation: "teacher",
  },
  impersonatorAdminId: 1,
};

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

const eventId = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

const event = (n: number, title: string, days: number, part: Partial<StoreEventSummary> = {}): StoreEventSummary => ({
  id: eventId(n),
  title,
  slug: `event-${n}`,
  coverUrl: null,
  startsAt: inDays(days),
  endsAt: new Date(inDays(days).getTime() + 90 * 60 * 1000),
  registrationClosesAt: null,
  isOnline: true,
  venue: null,
  capacity: null,
  published: true,
  updatedAt: inDays(-1),
  registrations: 0,
  ...part,
});

const site: Events["site"] = { state: "live", url: "https://example.teachapp.in", canChange: true, eligible: true };

const seminar = event(1, "Free SSC CGL strategy session", 12, { capacity: 100, registrations: 3 });
const saved: StoreEvent = {
  ...seminar,
  content: "<p>A 90 minute plan for the last two months, with time for your questions.</p>",
  coverKey: null,
  joinUrl: "https://meet.google.com/abc-defg-hij",
};

const list: Events = {
  site,
  events: [
    event(3, "Bank PO mock interview day", 40, { isOnline: false, venue: "Hall 2, Gandhi Maidan Road, Patna", published: false }),
    seminar,
    event(2, "Railway group D doubt session", -9, { registrations: 41 }),
  ],
};

const registrations: Registrations = {
  event: saved,
  registrations: [
    { id: 3, name: "Example Student", email: "student.one@example.com", phone: "9000000001", createdAt: inDays(-1) },
    { id: 2, name: "Sample Learner", email: "student.two@example.com", phone: "9000000002", createdAt: inDays(-2) },
    { id: 1, name: "Test Candidate With A Longer Name", email: "a.much.longer.address.for.wrapping@example.com", phone: "+14155550100", createdAt: inDays(-3) },
  ],
};

export default defineScreens({
  backend: {
    "auth/session_GET": session,
    "teacher/events/list_GET": list,
    "teacher/events/event_GET": { site, event: saved },
    "teacher/events/registrations_GET": registrations,
    "teacher/dashboard/overview_GET": pending,
    "teacher/creator-bonus/status_GET": pending,
    "teacher/live-teaching/status_GET": pending,
    "masterclasses/list_GET": pending,
  },
  screens: [
    { title: "Events", route: "/teacher/events" },
    { title: "No events yet", route: "/teacher/events", backend: { "teacher/events/list_GET": { site, events: [] } } },
    {
      title: "Plan without a website",
      route: "/teacher/events",
      backend: { "teacher/events/list_GET": { site: { state: "none", url: null, canChange: false, eligible: false }, events: [] } },
    },
    { title: "New event", route: "/teacher/events/new" },
    { title: "Edit event", route: `/teacher/events/${seminar.id}` },
    { title: "Registrations", route: `/teacher/events/${seminar.id}/registrations` },
    {
      title: "No registrations yet",
      route: `/teacher/events/${seminar.id}/registrations`,
      backend: { "teacher/events/registrations_GET": { event: { ...saved, registrations: 0 }, registrations: [] } },
    },
  ],
});