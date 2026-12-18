import { formatInZone } from "./spinWinRules";
import { freePostSlug, hasPostContent, MAX_POST_LENGTH, toPostSlug } from "./storePosts";

/*
 * Rules for the events teachers hold for the students of their own website. Client-safe, so the form
 * and the server agree. Events are never shown on Testkart: TeachApp reads store_events straight from
 * the database (its lib/events.ts), all but join_url, which only a registered student gets, from
 * endpoints/store/event/registration_GET.
 */

export const MAX_EVENTS = 500;
export const MAX_EVENT_TITLE = 150;
export const MAX_EVENT_LENGTH = MAX_POST_LENGTH;
export const MAX_EVENT_VENUE = 300;
export const MAX_JOIN_URL = 500;
export const MAX_EVENT_SEATS = 100_000;

/** Teachers type event times in this zone and students read them in it, wherever their device is. */
export const EVENT_TIME_ZONE = "Asia/Kolkata";

export const formatEventTime = (date: Date) => formatInZone(date, EVENT_TIME_ZONE);

/** The event's address on the website. */
export const storeEventPath = (slug: string) => `/events/${slug}`;

export const freeEventSlug = (title: string, taken: string[]) => freePostSlug(toPostSlug(title) ? "" : "event", title, taken);

/** What the teacher pasted as a full https address, or null when it is not one. */
export function joinUrlOf(text: string): string | null {
  const value = text.trim();
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

type EventTimes = { startsAt: Date; endsAt: Date | null; registrationClosesAt: Date | null };

const DAY_MS = 86_400_000;
// India keeps the same offset all year.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * When the event is over. Without an end time it runs until midnight in India on the day it starts.
 * TeachApp's lib/events.ts works it out the same way.
 */
export const eventEndsAt = ({ startsAt, endsAt }: Pick<EventTimes, "startsAt" | "endsAt">) =>
  endsAt ?? new Date((Math.floor((startsAt.getTime() + IST_OFFSET_MS) / DAY_MS) + 1) * DAY_MS - IST_OFFSET_MS);

export type EventDetails = EventTimes & {
  title: string;
  content: string;
  isOnline: boolean;
  joinUrl: string;
  venue: string;
  capacity: number | null;
};

/** Why these details cannot be saved, or null. `publishing` asks for everything a student needs. */
export function eventProblem(event: EventDetails, publishing: boolean): string | null {
  if (!event.title.trim()) return "Give the event a title.";
  if (event.endsAt && event.endsAt <= event.startsAt) return "The event must end after it starts.";
  if (event.registrationClosesAt && event.registrationClosesAt > eventEndsAt(event)) {
    return event.endsAt
      ? "Registration must close before the event ends."
      : "Without an end time, registration must close by the end of the day the event starts.";
  }
  if (event.capacity !== null && (!Number.isInteger(event.capacity) || event.capacity < 1 || event.capacity > MAX_EVENT_SEATS)) {
    return `Set between 1 and ${MAX_EVENT_SEATS.toLocaleString("en-IN")} seats, or leave it blank for no limit.`;
  }
  if (event.isOnline && event.joinUrl.trim() && !joinUrlOf(event.joinUrl)) return "Enter the joining link as a full https web address.";
  if (!publishing) return null;
  if (!event.isOnline && !event.venue.trim()) return "Add the venue before you publish.";
  if (!hasPostContent(event.content)) return "Describe the event before you publish it.";
  return null;
}

/** Without a closing time of its own, registration closes when the event starts. */
export const registrationDeadline = (event: EventTimes) => event.registrationClosesAt ?? event.startsAt;

/** Why a student cannot register right now, or null. TeachApp's lib/events.ts shows the same states. */
export function registrationProblem(event: EventTimes & { capacity: number | null }, registered: number, now = new Date()): string | null {
  if (eventEndsAt(event) <= now) return "This event has ended.";
  if (registrationDeadline(event) <= now) return "Registration for this event has closed.";
  if (event.capacity !== null && registered >= event.capacity) return "All seats for this event are taken.";
  return null;
}

/** A phone number as it is stored: Indian mobiles as 10 digits, others with their country code. Null when it is not one. */
export function eventPhoneOf(text: string): string | null {
  const digits = text.replace(/[\s()-]/g, "");
  const indian = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(digits);
  if (indian) return indian[1];
  return /^\+\d{8,15}$/.test(digits) ? digits : null;
}