import {sql} from "kysely";
import {db} from "./db";
import {isPlaceholderDisplayName} from "./isPlaceholderDisplayName";
import type {OutputType} from "../endpoints/experts/reviews_GET.schema";
type Row={id:number;rating:number;body:string|null;author:string|null;posted:Date|null;kind:string;title:string;total:string};
export async function expertReviewPage(teacherId:number,offset=0):Promise<OutputType>{
 const {rows}=await sql<Row>`SELECT r.id,r.rating,r.review_text AS body,r.reviewer_name AS author,r.created_at AS posted,
product.kind,product.title,count(*) OVER() AS total
FROM reviews r
JOIN (
 SELECT m.id, 'Test series' AS kind,m.title,1 AS category FROM mock_tests m
 WHERE m.teacher_id=${teacherId} AND m.is_published AND m.deleted_at IS NULL AND m.visibility='public'
 AND NOT EXISTS (SELECT 1 FROM live_tests l WHERE l.mock_test_id=m.id AND l.is_active AND l.visibility IS DISTINCT FROM 'public')
 UNION ALL
 SELECT c.id,'Course',c.title,2 FROM courses c WHERE c.teacher_id=${teacherId} AND c.status='published' AND c.visibility='public'
 UNION ALL
 SELECT d.id,'Study notes',d.title,3 FROM digital_products d WHERE d.teacher_id=${teacherId} AND d.status='published' AND d.visibility='public'
) product ON product.id=coalesce(r.mock_test_id,r.course_id,r.digital_product_id)
 AND product.category=CASE WHEN r.mock_test_id IS NOT NULL THEN 1 WHEN r.course_id IS NOT NULL THEN 2 ELSE 3 END
WHERE r.rating IN (4,5) AND EXISTS (SELECT 1 FROM teachers t WHERE t.id=${teacherId} AND t.is_active AND t.slug IS NOT NULL)
ORDER BY (nullif(btrim(r.review_text),'') IS NOT NULL) DESC,r.created_at DESC NULLS LAST,r.id DESC
LIMIT 6 OFFSET ${offset}`.execute(db);
 return {total:Number(rows[0]?.total??0),items:rows.map(r=>({
   id:r.id,rating:Number(r.rating),body:r.body?.trim()||"",posted:r.posted?new Date(r.posted).toISOString():null,
   author:!r.author?.trim()||isPlaceholderDisplayName(r.author)||/@|\d{8,}/.test(r.author)?"Student":r.author.trim(),
   kind:r.kind,title:r.title
 }))};
}
export async function initialExpertReviews(id:number){
 try{return await expertReviewPage(id)}catch{console.error("Unable to load expert reviews");return undefined}
}