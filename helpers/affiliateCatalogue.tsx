import { sql } from "kysely";
import { db } from "./db";
import { SITE_ORIGIN } from "./shareLinks";

export type AffiliateKind = "course" | "notes" | "test" | "bundle" | "live-course";
export type AffiliateProduct = { kind: AffiliateKind; id: string; title: string; slug: string; thumbnail: string | null; teacher: string; exam: string | null; price: number };

const catalogue = sql`
 SELECT 'course'::text kind, c.id::text id, c.title, c.slug, c.thumbnail_image_url thumbnail, t.display_name teacher, c.exam_name exam, CASE WHEN c.discount_price>0 AND c.discount_price<c.price THEN c.discount_price ELSE c.price END price
 FROM courses c JOIN teachers t ON t.id=c.teacher_id WHERE c.status='published' AND c.visibility='public'
 UNION ALL
 SELECT 'notes', d.id::text, d.title, d.slug, d.thumbnail_url, t.display_name, d.exam_name, CASE WHEN d.discount_price>0 AND d.discount_price<d.price THEN d.discount_price ELSE d.price END
 FROM digital_products d JOIN teachers t ON t.id=d.teacher_id WHERE d.status='published' AND d.is_published AND d.visibility='public'
 UNION ALL
 SELECT 'test', m.id::text, m.title,m.slug,m.thumbnail_url,t.display_name,m.exam_name, LEAST(m.price, COALESCE(m.discount_price,m.price))
 FROM mock_tests m JOIN teachers t ON t.id=m.teacher_id WHERE m.is_published AND m.visibility='public' AND m.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM live_tests l WHERE l.mock_test_id=m.id)
 UNION ALL
 SELECT 'bundle', b.id::text,b.title,b.slug,b.thumbnail_url,t.display_name,NULL::text,b.price
 FROM course_bundles b JOIN teachers t ON t.id=b.teacher_id WHERE b.is_published AND b.visibility='public' AND NOT EXISTS (SELECT 1 FROM course_bundle_items i JOIN live_tests l ON l.mock_test_id=i.mock_test_id WHERE i.bundle_id=b.id)
 UNION ALL
 SELECT 'live-course', c.id::text,c.title,c.slug,c.thumbnail_url,t.display_name,c.exam_name,c.price
 FROM live_courses c JOIN teachers t ON t.id=c.teacher_id WHERE c.status='published' AND (c.registration_deadline IS NULL OR c.registration_deadline>now()) AND (c.ends_on IS NULL OR c.ends_on>now())
`;
// Applies to both search results and server-side creation/validation of links.
const base = sql`FROM (${catalogue}) p WHERE p.slug IS NOT NULL AND p.slug <> '' AND p.price > 0
 AND NOT EXISTS (SELECT 1 FROM access_plans a WHERE a.content_id::text=p.id AND a.content_type::text=CASE p.kind WHEN 'course' THEN 'course' WHEN 'notes' THEN 'digital_product' WHEN 'test' THEN 'mock_test' WHEN 'bundle' THEN 'course_bundle' ELSE '' END AND a.price<=0)`;
const map = (row: AffiliateProduct): AffiliateProduct => ({...row, price: Number(row.price)});
const PAGE_SIZE=36;
// Rank only by verified, paid catalogue orders. A bundle purchase belongs to
// the bundle itself, not to every individual item included in that purchase.
const popularity=sql`
 WITH paid_orders AS (
   SELECT o.id,o.bundle_id,coalesce(o.paid_at,o.created_at) purchased_at
   FROM orders o WHERE o.status='completed' AND o.total_amount>0
     AND o.payment_method IN ('payu','cashfree') AND coalesce(o.gateway_env,'production')='production'
     AND o.refunded_at IS NULL AND NOT EXISTS (
       SELECT 1 FROM payment_refunds r WHERE r.order_id=o.id AND r.amount>0
         AND upper(r.status) NOT IN ('FAILED','CANCELLED','CANCELED')
     )
 ), paid_products AS (
   SELECT 'bundle'::text kind,bundle_id::text id,id AS order_id,purchased_at
   FROM paid_orders WHERE bundle_id IS NOT NULL
   UNION ALL
   SELECT CASE WHEN i.course_id IS NOT NULL THEN 'course' WHEN i.digital_product_id IS NOT NULL THEN 'notes'
     WHEN i.mock_test_id IS NOT NULL THEN 'test' WHEN i.live_course_id IS NOT NULL THEN 'live-course' END,
     coalesce(i.course_id::text,i.digital_product_id::text,i.mock_test_id::text,i.live_course_id::text),o.id,o.purchased_at
   FROM paid_orders o JOIN order_items i ON i.order_id=o.id
   WHERE o.bundle_id IS NULL AND i.price_at_purchase-coalesce(i.discount_amount,0)>0
 ), ranks AS (
   SELECT kind,id,count(DISTINCT order_id) FILTER(WHERE purchased_at>=now()-interval '30 days') recent,
     count(DISTINCT order_id) lifetime FROM paid_products WHERE kind IS NOT NULL GROUP BY kind,id
 )`;
export const affiliateCatalogue = {
 async search(q: string, kind: string, page: number, excludeTeacherId?: number) {
   const term = "%" + q.replace(/[%_\\]/g, c => "\\"+c) + "%";
   const filters = sql`AND (${kind}='all' OR p.kind=${kind}) AND (p.title ILIKE ${term} OR p.teacher ILIKE ${term} OR p.exam ILIKE ${term}) ${excludeTeacherId === undefined ? sql`` : sql`AND NOT affiliate_product_owned_by(p.kind,p.id,${excludeTeacherId})`}`;
   const rows = await sql<AffiliateProduct>`${popularity}, eligible AS (SELECT p.* ${base} ${filters})
     SELECT e.* FROM eligible e LEFT JOIN ranks r ON r.kind=e.kind AND r.id=e.id
     ORDER BY CASE WHEN ${q}<>'' AND e.title ILIKE ${term} THEN 0 ELSE 1 END,
       coalesce(r.recent,0) DESC,coalesce(r.lifetime,0) DESC,e.title,e.kind,e.id
     LIMIT ${PAGE_SIZE+1} OFFSET ${(page-1)*PAGE_SIZE}`.execute(db);
   return { products: rows.rows.slice(0,PAGE_SIZE).map(map), hasMore:rows.rows.length>PAGE_SIZE };
 },
 async find(kind: string, id: string, excludeTeacherId?: number) {
   const result = await sql<AffiliateProduct>`SELECT p.* ${base} AND p.kind=${kind} AND p.id=${id} ${excludeTeacherId === undefined ? sql`` : sql`AND NOT affiliate_product_owned_by(p.kind,p.id,${excludeTeacherId})`} LIMIT 1`.execute(db);
   return result.rows[0] ? map(result.rows[0]) : null;
 },
 path(product: AffiliateProduct) {
   const prefix = {course:"course",notes:"study-notes",test:"mock-test",bundle:"bundles","live-course":"live-courses"}[product.kind];
   return "/" + prefix + "/" + encodeURIComponent(product.slug);
 },
 linkUrl(code:string) { return SITE_ORIGIN+"/_api/affiliate/visit?ref="+encodeURIComponent(code); },
};