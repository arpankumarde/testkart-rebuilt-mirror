import {db} from "../../../helpers/db";
import {sql} from "kysely";
import {getAdminServerSessionOrThrow} from "../../../helpers/getAdminSession";
import {hasAdminModule} from "../../../helpers/adminPermissions";
import {istPeriod,istCalendarDate} from "../../../helpers/istReporting";
import {schema} from "./payu-totals_GET.schema";
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
export async function handle(request:Request){
  try{
    const {permissions}=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(permissions,["finance"]))return reply({error:"Finance access required."},403);
  }catch{return reply({error:"Sign in required."},401)}
  const input=schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if(!input.success)return reply({error:"Choose a valid date range."},400);
  const {period,startDate,endDate}=input.data;
  const {startDate:a,endDate:b}=istPeriod(period,startDate,endDate);
  const from=a?istCalendarDate(a):null;
  const until=b?istCalendarDate(b):null;
  const {rows:[result]}=await sql<{gross:string;net:string;partial:boolean}>`
    WITH bounds AS (
      SELECT greatest(${from}::date,(SELECT min(day) FROM payu_report_days)) AS first_day,
        least(${until}::date,${istCalendarDate()}::date+1) AS stop_day
    )
    SELECT coalesce(sum(round((report->>'gross')::numeric*100)),0) AS gross,
           coalesce(sum(round((report->>'net')::numeric*100)),0) AS net,
           (SELECT first_day IS NULL OR
             (SELECT count(*) FROM payu_report_days WHERE day>=first_day AND day<stop_day)<stop_day-first_day
             FROM bounds) AS partial
    FROM payu_saved_transfers
    WHERE true
      ${from?sql`AND settled_day>=${from}::date`:sql``}
      ${until?sql`AND settled_day<${until}::date`:sql``}
  `.execute(db);
  return reply({net:Number(result.net)/100,deductions:(Number(result.gross)-Number(result.net))/100,partial:result.partial});
}