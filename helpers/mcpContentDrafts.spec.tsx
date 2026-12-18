import { schema as currentAffairsSchema } from "../endpoints/admin/current-affairs/save_POST.schema";
import { schema as examNewsSchema } from "../endpoints/admin/exam-news/save_POST.schema";
import { schema as glossarySchema } from "../endpoints/admin/glossary/save_POST.schema";
import { validateCurrentAffairs } from "./currentAffairsValidation";
import { validateExamNews } from "./examNewsValidation";
import { emptyGecEvent, emptyGecExam, gecExamInputSchema } from "./gecExamInput";
import { type GecExam, type GecPageContent } from "./gecModel";
import {
  buildWriteBody,
  calendarExamSaveBody,
  calendarPageSaveBody,
  currentAffairsSaveBody,
  examNewsSaveBody,
  glossarySaveBody,
} from "./mcpContentDrafts";
import { extractEndpointError } from "./mcpServer";

const ADMIN_ID = 7;

/** What reaches the endpoint: the body goes over as JSON, which drops undefined. */
const sent = (body: unknown) => JSON.parse(JSON.stringify(body));

const story = {
  headline: "Parliament passes a bill",
  keyPoints: "<p>Summary</p>",
  sources: [{ url: "https://pib.gov.in/a" }],
};

describe("current affairs saves", () => {
  it("completes a new digest the endpoint accepts, by the calling admin", () => {
    const body = currentAffairsSchema.parse(
      sent(
        currentAffairsSaveBody(
          {
            contentType: "daily_digest",
            title: "Current Affairs",
            digestDate: "2026-12-28",
            items: [story],
            quiz: { title: "Quiz", questions: [{ question: "Q", options: ["a", "b", "c", "d"], correctOption: 0, explanation: "E" }] },
          },
          null,
          ADMIN_ID
        )
      )
    );
    expect(body.status).toBe("draft");
    expect(body.authorId).toBe(ADMIN_ID);
    expect(body.quiz?.questionCount).toBe(1);
    expect(validateCurrentAffairs({ ...body, status: "published" })).toEqual([]);
  });

  const live = {
    ...sent(currentAffairsSaveBody({ contentType: "daily_digest", title: "Live", items: [{ ...story, slug: "kept" }] }, null, 3)),
    id: 12,
    status: "published",
    publishAt: "2026-12-01T09:30",
    publishedAt: "2026-12-01T04:00:12.000Z",
    summary: "Old summary",
    previousSlugs: [],
  };

  it("changes only the fields sent, and keeps a live post live at its own time", () => {
    const body = currentAffairsSaveBody({ id: 12, title: "New title", summary: null }, live, ADMIN_ID);
    expect(body.title).toBe("New title");
    expect(body.summary).toBe("");
    expect(body.items[0].slug).toBe("kept");
    expect(body.authorId).toBe(3);
    expect(body.status).toBe("published");
    expect(body.publishAt).toBe("");
  });

  it("accepts a record sent back as it was read", () => {
    expect(() => currentAffairsSchema.parse(sent(currentAffairsSaveBody(live, live, ADMIN_ID)))).not.toThrow();
  });

  it("never publishes or takes down through a save", () => {
    expect(() => currentAffairsSaveBody({ contentType: "daily_digest", status: "published" }, null, ADMIN_ID)).toThrow();
    expect(() => currentAffairsSaveBody({ id: 12, status: "draft" }, live, ADMIN_ID)).toThrow();
    expect(() => currentAffairsSaveBody({ id: 12, status: "scheduled" }, live, ADMIN_ID)).toThrow();
    expect(() => currentAffairsSaveBody({ id: 12, status: "scheduled" }, { ...live, status: "archived" }, ADMIN_ID)).toThrow();
    expect(currentAffairsSaveBody({ id: 12 }, { ...live, status: "scheduled" }, ADMIN_ID).publishAt).toBe("2026-12-01T09:30");
  });

  it("refuses misspelt fields instead of dropping them", () => {
    expect(() => currentAffairsSaveBody({ contentType: "daily_digest", headline: "x" }, null, ADMIN_ID)).toThrowError(/headline/);
    expect(() => currentAffairsSaveBody({ contentType: "daily_digest", items: [{ title: "x" }] }, null, ADMIN_ID)).toThrowError(
      /items\[0\]/
    );
    expect(() => currentAffairsSaveBody({ title: "x" }, null, ADMIN_ID)).toThrowError(/contentType/);
  });
});

describe("exam news saves", () => {
  it("completes a story the endpoint accepts", () => {
    const body = examNewsSchema.parse(
      sent(
        examNewsSaveBody(
          {
            newsType: "result",
            title: "Result out",
            summary: "The result is out.",
            body: "<p>Story</p>",
            keyDates: [{ eventName: "Result", resultDate: "To be announced" }],
          },
          null,
          ADMIN_ID
        )
      )
    );
    expect(body.status).toBe("draft");
    expect(validateExamNews({ ...body, status: "published" })).toEqual([]);
  });

  it("keeps unsent lists and requires a type for a new story", () => {
    const stored = { ...sent(examNewsSaveBody({ newsType: "result", title: "A", sources: [{ url: "https://a.in" }] }, null, 3)), id: 4 };
    expect(examNewsSaveBody({ id: 4, title: "B" }, stored, ADMIN_ID).sources).toEqual([{ name: "", url: "https://a.in" }]);
    expect(() => examNewsSaveBody({ title: "A" }, null, ADMIN_ID)).toThrowError(/newsType/);
  });
});

describe("glossary saves", () => {
  it("drafts by default and never takes a live term down", () => {
    const stored = { ...glossarySaveBody({ term: "Mock test", category: "test_types", definition: "A practice test." }, null), id: 2 };
    expect(glossarySchema.parse(sent(stored)).status).toBe("draft");
    const live = { ...stored, status: "published" };
    expect(glossarySaveBody({ id: 2, definition: "New." }, live).status).toBe("published");
    expect(() => glossarySaveBody({ id: 2, status: "draft" }, live)).toThrowError(/glossary_unpublish/);
  });
});

describe("exams calendar saves", () => {
  const event = (id: number, type: "exam" | "result", startDate: string) => ({
    ...emptyGecEvent(type),
    id,
    startDate,
    dateStatus: "confirmed",
    notes: "keep",
    sortOrder: id * 10,
  });
  const { testkartExamId: _exam, events: _events, ...blank } = emptyGecExam();
  const stored = {
    ...blank,
    id: 5,
    slug: "ssc-cgl",
    name: "SSC CGL",
    conductingBody: "SSC",
    testkartExam: { id: 9, name: "SSC CGL", slug: "ssc-cgl" },
    events: [event(1, "exam", "2027-02-01"), event(2, "result", "2027-05-01")],
  } as unknown as GecExam & Record<string, unknown>;

  it("keeps every date that is not mentioned", () => {
    const body = gecExamInputSchema.parse(
      sent(
        calendarExamSaveBody(
          { id: 5, vacancies: 100, events: [{ id: 1, startDate: "2027-02-09" }, { type: "admit_card", dateStatus: "tba" }] },
          stored
        )
      )
    );
    expect(body.vacancies).toBe(100);
    expect(body.testkartExamId).toBe(9);
    expect(body.events.map((e) => [e.id, e.type, e.startDate])).toEqual([
      [1, "exam", "2027-02-09"],
      [2, "result", "2027-05-01"],
      [undefined, "admit_card", null],
    ]);
    expect(body.events[0].notes).toBe("keep");
  });

  it("removes a date only by its id", () => {
    expect(calendarExamSaveBody({ id: 5, removeEventIds: [2] }, stored).events.map((e) => e.id)).toEqual([1]);
    expect(() => calendarExamSaveBody({ id: 5, removeEventIds: [77] }, stored)).toThrow();
    expect(() => calendarExamSaveBody({ id: 5, events: [{ id: 77 }] }, stored)).toThrow();
    expect(() => calendarExamSaveBody({ id: 5, events: [{ type: "exam" }] }, stored)).toThrow();
    expect(() => calendarExamSaveBody({ name: "x" }, null)).toThrow();
  });

  it("changes only the named parts of a page block", () => {
    const page = {
      sections: { faqs: { title: "FAQs", navLabel: "FAQs", intro: "", note: "" }, related: { title: "Related" } },
      faqs: [{ id: "a", question: "Q", answer: "A", published: true }],
      hero: { h1: "Calendar" },
    } as unknown as GecPageContent;
    const { page: next } = calendarPageSaveBody(
      { block: "faqs", content: { section: { title: "Questions" }, faqs: [...page.faqs, { question: "N", answer: "M", published: true }] } },
      page
    );
    expect(next.sections.faqs.title).toBe("Questions");
    expect(next.sections.faqs.navLabel).toBe("FAQs");
    expect(next.faqs[0].id).toBe("a");
    expect(next.faqs[1].id).toBeTruthy();
    expect(page.faqs.length).toBe(1);
    expect(() => calendarPageSaveBody({ block: "faqs", content: { hero: {} } }, page)).toThrowError(/hero/);
    expect(() => calendarPageSaveBody({ block: "footer", content: {} }, page)).toThrow();
  });
});

describe("write bodies", () => {
  it("reads the stored record only when a save names one", async () => {
    const read = jasmine.createSpy("read").and.resolveTo({ post: { id: 4, title: "Old", newsType: "result", status: "draft" } });
    const body = (await buildWriteBody("admin/exam-news/save", { id: 4, summary: "S" }, ADMIN_ID, read)) as { title: string };
    expect(read).toHaveBeenCalledOnceWith("admin/exam-news/get", { id: 4 });
    expect(body.title).toBe("Old");
    await buildWriteBody("admin/exam-news/save", { newsType: "result", title: "New" }, ADMIN_ID, read);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("passes other writes through, filling the calendar's optional fields", async () => {
    const read = jasmine.createSpy("read");
    expect(await buildWriteBody("admin/news/delete", { id: 1 }, ADMIN_ID, read)).toEqual({ id: 1 });
    expect(await buildWriteBody("admin/govt-exams-calendar/publish", { summary: "S" }, ADMIN_ID, read)).toEqual({
      summary: "S",
      addToPublicLog: false,
      publicText: "",
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("names the fields an endpoint turned down", () => {
    expect(extractEndpointError({ error: "1 field needs attention", issues: [{ path: "summary", message: "Write it" }] })).toBe(
      "1 field needs attention. summary: Write it"
    );
    expect(extractEndpointError({ error: "Nope" })).toBe("Nope");
  });
});
