import { eventEndsAt, eventPhoneOf, eventProblem, freeEventSlug, joinUrlOf, registrationProblem, type EventDetails } from "./storeEvents";

const at = (time: string) => new Date(`2027-01-20T${time}:00+05:30`);

const event: EventDetails = {
  title: "SSC CGL strategy session",
  content: "<p>Bring your questions.</p>",
  startsAt: at("18:00"),
  endsAt: at("19:30"),
  registrationClosesAt: null,
  isOnline: true,
  joinUrl: "",
  venue: "",
  capacity: null,
};

describe("eventProblem", () => {
  it("accepts a complete event, with the joining link still to come", () => {
    expect(eventProblem(event, true)).toBeNull();
  });

  it("refuses times that do not fit together", () => {
    expect(eventProblem({ ...event, endsAt: event.startsAt }, false)).toContain("end after");
    expect(eventProblem({ ...event, registrationClosesAt: at("20:00") }, false)).toContain("Registration must close");
  });

  it("asks for the venue and description only when publishing", () => {
    const bare = { ...event, isOnline: false, content: "" };
    expect(eventProblem(bare, false)).toBeNull();
    expect(eventProblem(bare, true)).toContain("venue");
    expect(eventProblem({ ...bare, venue: "Hall 2, Patna" }, true)).toContain("Describe");
  });

  it("checks seats and the joining link", () => {
    expect(eventProblem({ ...event, capacity: 0 }, false)).toContain("seats");
    expect(eventProblem({ ...event, joinUrl: "javascript:alert(1)" }, false)).toContain("https");
    expect(eventProblem({ ...event, joinUrl: "meet.google.com/abc-defg-hij" }, false)).toBeNull();
  });
});

describe("registrationProblem", () => {
  it("closes at the start unless the teacher set a time", () => {
    expect(registrationProblem(event, 0, at("17:59"))).toBeNull();
    expect(registrationProblem(event, 0, at("18:00"))).toContain("closed");
    expect(registrationProblem({ ...event, registrationClosesAt: at("19:00") }, 0, at("18:30"))).toBeNull();
    expect(registrationProblem({ ...event, registrationClosesAt: at("12:00") }, 0, at("13:00"))).toContain("closed");
  });

  it("reports an ended or full event", () => {
    expect(registrationProblem(event, 0, at("20:00"))).toContain("ended");
    expect(registrationProblem({ ...event, capacity: 2 }, 1, at("10:00"))).toBeNull();
    expect(registrationProblem({ ...event, capacity: 2 }, 2, at("10:00"))).toContain("seats");
  });
});

describe("an event without an end time", () => {
  const open = { ...event, endsAt: null };
  const midnight = new Date("2027-01-21T00:00:00+05:30");

  it("runs until midnight in India on the day it starts", () => {
    expect(eventEndsAt(open)).toEqual(midnight);
    expect(eventEndsAt({ startsAt: at("00:00"), endsAt: null })).toEqual(midnight);
    expect(eventEndsAt(event)).toEqual(at("19:30"));
  });

  it("can be published, and registration closes by that midnight", () => {
    expect(eventProblem(open, true)).toBeNull();
    expect(eventProblem({ ...open, registrationClosesAt: midnight }, false)).toBeNull();
    expect(eventProblem({ ...open, registrationClosesAt: new Date(midnight.getTime() + 60_000) }, false)).toContain("end of the day");
  });

  it("counts as ended after that midnight", () => {
    const late = { ...open, registrationClosesAt: at("23:00") };
    expect(registrationProblem(late, 0, at("22:00"))).toBeNull();
    expect(registrationProblem(late, 0, midnight)).toContain("ended");
  });
});

describe("joinUrlOf", () => {
  it("completes a bare address and refuses anything but https", () => {
    expect(joinUrlOf("zoom.us/j/123")).toBe("https://zoom.us/j/123");
    expect(joinUrlOf("http://zoom.us/j/123")).toBeNull();
    expect(joinUrlOf("not a link")).toBeNull();
  });
});

describe("eventPhoneOf", () => {
  it("stores Indian mobiles the same way however they are typed", () => {
    for (const typed of ["9876543210", "+91 98765 43210", "098765-43210"]) expect(eventPhoneOf(typed)).toBe("9876543210");
    expect(eventPhoneOf("+1 415 555 0100")).toBe("+14155550100");
    expect(eventPhoneOf("12345")).toBeNull();
  });
});

describe("freeEventSlug", () => {
  it("falls back to a plain word and avoids addresses already used", () => {
    expect(freeEventSlug("मुफ़्त सेमिनार", [])).toBe("event");
    expect(freeEventSlug("Open day", ["open-day"])).toBe("open-day-2");
  });
});