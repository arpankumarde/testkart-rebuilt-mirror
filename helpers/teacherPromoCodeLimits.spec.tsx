import {
  latestTeacherPromoEnd,
  teacherPromoEndRefusal,
  TEACHER_PROMO_END_REQUIRED_MESSAGE,
} from "./teacherPromoCodeLimits";
import { schema as createSchema } from "../endpoints/teacher/promo-codes/create_POST.schema";

const now = new Date("2026-12-31T11:00:00.000Z");

describe("latestTeacherPromoEnd", () => {
  it("ends with the IST day six months from now", () => {
    expect(latestTeacherPromoEnd(null, now).toISOString()).toBe("2027-06-30T18:29:59.999Z");
  });

  it("counts from the start of a scheduled code", () => {
    const start = new Date("2027-02-10T06:00:00.000Z");
    expect(latestTeacherPromoEnd(start, now).toISOString()).toBe("2027-08-10T18:29:59.999Z");
  });

  it("counts from now for a code that has already started", () => {
    const start = new Date("2026-03-01T06:00:00.000Z");
    expect(latestTeacherPromoEnd(start, now).toISOString()).toBe("2027-06-30T18:29:59.999Z");
  });

  it("uses the last day of a shorter month", () => {
    const start = new Date("2027-08-31T06:00:00.000Z");
    expect(latestTeacherPromoEnd(start, now).toISOString()).toBe("2028-02-29T18:29:59.999Z");
  });
});

describe("teacherPromoEndRefusal", () => {
  it("refuses a missing end date", () => {
    expect(teacherPromoEndRefusal({ validUntil: null }, null, now)).toBe(TEACHER_PROMO_END_REQUIRED_MESSAGE);
    expect(teacherPromoEndRefusal({ validUntil: null }, { validUntil: null }, now)).toBe(TEACHER_PROMO_END_REQUIRED_MESSAGE);
  });

  it("allows an end on the last day and refuses the day after", () => {
    expect(teacherPromoEndRefusal({ validUntil: new Date("2027-06-30T18:29:00.000Z") }, null, now)).toBeNull();
    expect(teacherPromoEndRefusal({ validUntil: new Date("2027-06-30T18:30:00.000Z") }, null, now)).toContain("30 Jun");
  });

  it("keeps a later end saved before the limit, but not a new one", () => {
    const saved = { validUntil: new Date("2027-12-16T06:42:00.000Z") };
    expect(teacherPromoEndRefusal({ validUntil: new Date(saved.validUntil) }, saved, now)).toBeNull();
    expect(teacherPromoEndRefusal({ validUntil: new Date("2027-11-16T06:42:00.000Z") }, saved, now)).not.toBeNull();
  });
});

describe("teacher promo code create schema", () => {
  const base = { code: "launch20", discountType: "percentage", discountValue: 20, appliesTo: "all" };
  const messagesFor = (validUntil: unknown) => {
    const result = createSchema.safeParse({ ...base, validUntil });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  it("needs an end date", () => {
    expect(messagesFor(null)).toEqual([TEACHER_PROMO_END_REQUIRED_MESSAGE]);
    expect(messagesFor(undefined)).toEqual([TEACHER_PROMO_END_REQUIRED_MESSAGE]);
  });

  it("accepts one month and refuses seven", () => {
    const day = 24 * 60 * 60 * 1000;
    expect(messagesFor(new Date(Date.now() + 30 * day))).toEqual([]);
    expect(messagesFor(new Date(Date.now() + 215 * day)).length).toBe(1);
  });
});