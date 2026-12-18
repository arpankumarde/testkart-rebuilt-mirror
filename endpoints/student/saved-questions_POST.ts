import { db } from "../../helpers/db";
import { sql } from "kysely";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { schema } from "./saved-questions_POST.schema";
import { hasStudentAccessToTestItem } from "../../helpers/hasStudentPurchasedTestItem";
import { getLiveTestForTestItem,liveTestWindowError,LIVE_TEST_SUBMIT_GRACE_MS } from "../../helpers/liveTestAttemptWindow";

export async function handle(request:Request){
 const session=await getServerUserSession(request).catch(()=>null);
 if(session?.user.role!=="student") return new Response(null,{status:403});
 const uid=session.user.id;
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return new Response(null,{status:400});
 const x=parsed.data;
 const reply=(data:object)=>Response.json(data,{headers:{"Cache-Control":"private, no-store"}});
 if(x.action==="set"){
   if(x.saved){
     const q=await db.selectFrom("testQuestions as q").innerJoin("testAttempts as a","a.testId","q.testId")
       .select("q.testId").where("q.id","=",x.id).where("a.studentId","=",uid).executeTakeFirst();
     if(!q || !await hasStudentAccessToTestItem(uid,q.testId))return new Response(null,{status:403});
     const live=await getLiveTestForTestItem(q.testId);
     if(live && liveTestWindowError(live,"continue"))return new Response(null,{status:403});
     await sql`insert into student_saved_questions(student_id,question_id) values(${uid},${x.id}) on conflict do nothing`.execute(db);
   }else await sql`delete from student_saved_questions where student_id=${uid} and question_id=${x.id}`.execute(db);
   return reply({});
 }
 if(x.action==="ids"){
   const list=await db.selectFrom("studentSavedQuestions").select("questionId").where("studentId","=",uid).execute();
   return reply({ids:list.map(r=>r.questionId)});
 }
 const exam=sql`coalesce(nullif(trim(e.exam_name),''),nullif(trim(m.exam_name),''),'Other exams')`;
 const from=sql`from student_saved_questions s join test_questions q on q.id=s.question_id
 join mock_test_items i on i.id=q.test_id join mock_tests m on m.id=i.package_id
 left join exams e on e.id=m.exam_id
 left join live_tests l on l.mock_test_id=m.id
 where s.student_id=${uid} and i.deleted_at is null and m.deleted_at is null
 and ((l.id is null and (i.is_free or exists(select 1 from mock_test_enrollments a where a.student_id=s.student_id and a.mock_test_id=m.id and (a.access_expires_at is null or a.access_expires_at>now()))))
 or (l.id is not null and l.end_time + ${LIVE_TEST_SUBMIT_GRACE_MS} * interval '1 millisecond' <= now() and exists(select 1 from live_test_enrollments b where b.student_id=s.student_id and b.live_test_id=l.id)))`;
 const tags=await sql<{exam:string}>`select distinct ${exam} as exam ${from} order by exam`.execute(db);
 const result=await sql`select q.id,q.question_text,q.question_type,q.paragraph_text,q.option_a,q.option_b,q.option_c,q.option_d,q.option_e,
 q.match_data,q.correct_option,q.correct_options,q.numerical_answer,q.explanation,
 ${exam} as exam,m.title as series,i.title as paper ${from}
 ${x.exam?sql`and ${exam}=${x.exam}`:sql``} order by s.saved_at desc,s.question_id desc limit 16 offset ${x.page*15}`.execute(db);
 return reply({rows:result.rows.slice(0,15),more:result.rows.length>15,exams:tags.rows.map(t=>t.exam)});
}