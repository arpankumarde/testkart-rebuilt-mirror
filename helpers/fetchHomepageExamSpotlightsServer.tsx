import { sql } from "kysely";
import { db } from "./db";
import type { SpotlightExam, SpotlightConfig } from "./homepageExamSpotlight";

export async function fetchHomepageExamSpotlightsServer():Promise<SpotlightExam[]> {
  const result=await sql<SpotlightExam>`
    SELECT e.id AS "examId",e.exam_name AS "examName",e.exam_slug AS "examSlug"
    FROM homepage_exam_spotlights s JOIN exams e ON e.id=s.exam_id
    WHERE s.enabled AND (s.starts_on IS NULL OR s.starts_on <= (now() AT TIME ZONE 'Asia/Kolkata')::date)
      AND (s.ends_on IS NULL OR s.ends_on >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
    ORDER BY s.position,e.id
  `.execute(db);
  return result.rows;
}
export async function fetchAdminExamSpotlights() {
  const [selected, exams] = await Promise.all([
    sql<SpotlightConfig>`SELECT e.id AS "examId",e.exam_name AS "examName",e.exam_slug AS "examSlug",
      s.enabled,s.starts_on::text AS "startsOn",s.ends_on::text AS "endsOn"
      FROM homepage_exam_spotlights s JOIN exams e ON e.id=s.exam_id ORDER BY s.position,e.id`.execute(db),
    sql<SpotlightExam>`SELECT id AS "examId",exam_name AS "examName",exam_slug AS "examSlug" FROM exams ORDER BY exam_name,id`.execute(db)
  ]);
  return {selected:selected.rows,exams:exams.rows};
}