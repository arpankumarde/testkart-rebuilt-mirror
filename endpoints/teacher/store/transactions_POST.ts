import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {loadStoreOverview,requireStoreOwner,StoreRefusal,storeErrorResponse} from "../../../helpers/teacherStore";
import {getTeacherLimits} from "../../../helpers/teacherPlanAccess";
import {schema,pageSize,type Transaction,type OutputType} from "./transactions_POST.schema";

export async function handle(request:Request){
  try{
    const teacherId=await requireStoreOwner(request);
    const overview=await loadStoreOverview(teacherId);
    if(overview.store?.state!=="live")throw new StoreRefusal("A live website is required.",403);
    const {source,status,search,page}=schema.parse(await request.json());
    const contacts=(await getTeacherLimits(teacherId)).limits.studentContacts;
    // Allocate checkout discounts before filtering to this seller. Never return another seller's lines.
    const {rows}=await sql<Transaction & {matches:string}>`
WITH lines AS (
 SELECT o.id, o.user_id, o.created_at, o.status, o.total_amount,
   CASE WHEN o.store_id IS NULL THEN 'Testkart' ELSE 'TeachApp' END AS source,
   coalesce(tf.teacher_id,b.teacher_id,m.teacher_id,c.teacher_id,d.teacher_id,l.teacher_id,g.teacher_id,i.mentorship_teacher_id,mb.teacher_id) AS owner_id,
   coalesce(fr.form_title,b.title,m.title,c.title,d.title,l.title,g.title,'Mentorship') AS title,
   i.id AS item, greatest(0, i.price_at_purchase*i.quantity-coalesce(i.discount_amount,0)) AS weight
 FROM orders o
 LEFT JOIN teach_form_responses fr ON fr.order_id=o.id
 LEFT JOIN teach_forms tf ON tf.id=fr.form_id
 LEFT JOIN course_bundles b ON b.id=o.bundle_id
 LEFT JOIN order_items i ON i.order_id=o.id AND o.bundle_id IS NULL
 LEFT JOIN mock_tests m ON m.id=i.mock_test_id
 LEFT JOIN courses c ON c.id=i.course_id
 LEFT JOIN digital_products d ON d.id=i.digital_product_id
 LEFT JOIN live_courses l ON l.id=i.live_course_id
 LEFT JOIN group_lessons g ON g.id=i.group_lesson_id
 LEFT JOIN mentorship_bookings mb ON mb.id=i.mentorship_booking_id
 WHERE o.gateway_env IS DISTINCT FROM 'sandbox'
   AND o.payment_method IS DISTINCT FROM 'teacher_sponsored'
   AND NOT EXISTS (SELECT 1 FROM teacher_sponsored_enrollments t WHERE t.order_id=o.id)
   AND (o.store_id IS NULL OR EXISTS (SELECT 1 FROM stores s WHERE s.id=o.store_id AND s.teacher_id=${teacherId} AND s.status='active'))
), shares AS (
 SELECT *,sum(weight) over(partition by id) AS basis,
 sum(weight) over(partition by id order by item) AS running,
 count(*) over(partition by id) AS n
 FROM lines
), mine AS (
 SELECT id,user_id,created_at,source,status,
   string_agg(distinct title,', ' order by title) AS product,
   sum(CASE WHEN n=1 THEN total_amount
     WHEN basis>0 THEN round(total_amount*running/basis,2)-round(total_amount*(running-weight)/basis,2)
     ELSE 0 END) AS amount
 FROM shares WHERE owner_id=${teacherId}
 GROUP BY id,user_id,created_at,source,status
), orders_for_teacher AS (
 SELECT a.id,a.created_at AS placed,a.source,a.product,a.amount,
   CASE WHEN a.status='completed' THEN CASE WHEN a.amount=0 THEN 'Free' ELSE 'Success' END
        ELSE initcap(a.status::text) END AS outcome,
   coalesce(nullif(trim(u.display_name),''),'Student') AS student,
   CASE WHEN ${contacts} AND u.is_active AND u.mobile_verified THEN u.mobile_number END AS phone
 FROM mine a LEFT JOIN students u ON u.id=a.user_id
)
 SELECT *,count(*) over() AS matches FROM orders_for_teacher
 WHERE true
 ${source==="All"?sql``:sql`AND source=${source}`}
 ${status==="All"?sql``:sql`AND outcome=${status}`}
 ${search?sql`AND (strpos(lower(student),lower(${search}))>0 OR strpos(lower(product),lower(${search}))>0
 OR strpos(phone,${search})>0 OR id::text=${search.replace(/^#/,"")})`:sql``}
 ORDER BY placed DESC NULLS LAST,id DESC
 LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}`.execute(db);
    const data:OutputType={contacts,total:Number(rows[0]?.matches??0),rows:rows.map(({matches,...row})=>({...row,amount:Number(row.amount)}))};
    return Response.json(data,{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){return storeErrorResponse(error)}
}