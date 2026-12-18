import { getServerUserSession } from "../../helpers/getServerUserSession";
import { educatorStats } from "../../helpers/educatorStats";
export async function handle(request: Request) {
 const {user,teacherRole,effectiveTeacherId}=await getServerUserSession(request);
 if(user.role!=="teacher"||teacherRole==="manager"||!effectiveTeacherId)return new Response(null,{status:403});
 const {count,peak}=await educatorStats(effectiveTeacherId);
 return Response.json({count,peak},{headers:{"Cache-Control":"private, no-store"}});
}