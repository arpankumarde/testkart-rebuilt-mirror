import { z } from "zod";

export const MAX_EXAM_SPOTLIGHTS = 8;
export const spotlightQueryKey = ["homepage", "exam-spotlights"] as const;
export const spotlightCourseFilters = (examId:number) => ({
  examId:String(examId), sortBy:"popular" as const, priceType:"paid" as const, page:"1",limit:"12"
});
export const spotlightCourseKey = (examId:number) => ["homepage","spotlight-courses",examId] as const;
export type SpotlightExam = { examId:number; examName:string; examSlug:string };
/** Exams whose spotlight shows resources only, without the featured course card. */
const EXAMS_WITHOUT_COURSE_CARD = new Set(["cbse-class-10", "cbse-class-12"]);
export const showsSpotlightCourse = (exam:SpotlightExam) => !EXAMS_WITHOUT_COURSE_CARD.has(exam.examSlug);
export type SpotlightConfig = SpotlightExam & { enabled:boolean; startsOn:string|null; endsOn:string|null };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const d = new Date(value+"T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === value;
}, "Enter a valid date").nullable();
export const spotlightConfigSchema = z.object({
  exams:z.array(z.object({examId:z.number().int().positive(),enabled:z.boolean(),startsOn:date,endsOn:date})
    .refine(e=>!e.startsOn || !e.endsOn || e.startsOn<=e.endsOn,"End date must be on or after start date"))
    .max(MAX_EXAM_SPOTLIGHTS)
    .refine(rows=>new Set(rows.map(r=>r.examId)).size===rows.length,"Each exam can appear only once"),
});