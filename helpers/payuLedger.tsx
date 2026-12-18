import {createHash} from "crypto";
import {PAYU_MODE} from "./_publicConfigs";
import {normalizeSettlement} from "./payuSettlementData";
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
async function readPage(from:string,to:string,page:number){
  const key=process.env.PAYU_MERCHANT_KEY;
  const secret=process.env.PAYU_MERCHANT_SALT;
  if(!key||!secret)return reply({error:"PayU merchant credentials are missing."},503);
  const test=PAYU_MODE!=="production";
  const size=1000;
  const url=new URL("/settlement/range",test?"https://apitest.payu.in":"https://info.payu.in");
  url.search=new URLSearchParams({dateFrom:from,dateTo:to,page:String(page),pageSize:String(size)}).toString();
  const date=new Date().toUTCString();
  const signature=createHash("sha512").update("|"+date+"|"+secret).digest("hex");
  const authorization='hmac username="'+key+'", algorithm="sha512", headers="date", signature="'+signature+'"';
  try{
    const res=await fetch(url,{headers:{date,authorization,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
    const body=await res.text();
    if(res.status===401||res.status===403||/invalid signature|unauthori[sz]ed/i.test(body.slice(0,240)))return reply({error:"PayU denied access. Check settlement API access and merchant credentials."},502);
    if(res.status===429)return reply({error:"PayU request limit reached. Please retry shortly."},429);
    // Keep long PayU identifiers intact even when encoded as JSON numbers.
    const data=JSON.parse(body.replace(/("(?:settlementId|utrNumber|payuId|merchantTransactionId)"\s*:\s*)(\d{16,})(?=\s*[,}])/g,'$1"$2"'));
    if(String(data.status)==="1"&&/^no data found/i.test(data.message)&&[200,404].includes(res.status))return reply({rows:[],more:false,test});
    const result=data.result;
    if(!res.ok||String(data.status)!=="0"||!Array.isArray(result?.data)){
      return reply({error:"PayU could not return this report (HTTP "+res.status+"). Check settlement API access or retry."},502);
    }
    const rows=result.data.map(normalizeSettlement);
    const more=Number(result.totalCount)>page*size;
    if(more&&!rows.length)throw Error("Incomplete page");
    return reply({rows,more,test});
  }catch{return reply({error:"Could not read the PayU settlement report. Please retry."},502)}
}
import {db} from "./db";
import {sql} from "kysely";
import {combineSettlements} from "./payuSettlementData";
import {istCalendarDate,shiftCalendarDate} from "./istReporting";
import type {Settlement} from "../endpoints/admin/orders/payu-settlements_GET.schema";

export async function saveStatement(from:string,to:string){
  if(PAYU_MODE!=="production")throw Error("Production settlement account required");
  const parts:Settlement[]=[];
  for(let page=1;;page++){
    const response=await readPage(from,to,page);
    const data=await response.json();
    if(!response.ok||data.test)throw Error(data.error||"PayU report failed");
    parts.push(...data.rows);
    if(!data.more)break;
    if(page>=100)throw Error("Incomplete statement");
  }
  const rows=combineSettlements(parts);
  await db.transaction().execute(async tx=>{
    if(rows.length)await sql`insert into payu_saved_transfers(settlement_id,utr,settled_day,report)
      select r->>'id',r->>'utr',left(r->>'date',10)::date,r from jsonb_array_elements(${JSON.stringify(rows)}::text::jsonb) r
      on conflict(settlement_id,utr) do update set report=excluded.report,settled_day=excluded.settled_day,saved_at=now()
      where payu_saved_transfers.report is distinct from excluded.report
      and jsonb_array_length(excluded.report->'entries')>=jsonb_array_length(payu_saved_transfers.report->'entries')`.execute(tx);
    await sql`insert into payu_report_days(day) select ${from}::date+i from generate_series(0,${to}::date-${from}::date) i
      on conflict(day) do update set synced_at=now()`.execute(tx);
  });
  return rows.length;
}
export async function importMissing(limit:number){
  const today=istCalendarDate();
  const {rows}=await sql<{day:string}>`select to_char(d,'YYYY-MM-DD') AS day from generate_series('2025-10-01'::timestamp,${today}::timestamp,'1 day') d
    where not exists(select 1 from payu_report_days p where p.day=d::date) order by d desc`.execute(db);
  let ranges=0,records=0;
  for(let i=0;i<rows.length&&ranges<limit;i++){
    const to=rows[i].day;
    while(rows[i+1]&&rows[i+1].day>=shiftCalendarDate(to,-2))i++;
    records+=await saveStatement(rows[i].day,to);
    ranges++;
  }
  return {ranges,records};
}
export async function updateRecent(){
  const today=istCalendarDate();
  const check=await sql`select 1 from payu_report_days where day=${today}::date and synced_at>now()-interval '1 hour'`.execute(db);
  if(check.rows.length)return false;
  await saveStatement(shiftCalendarDate(today,-2),today);
  return true;
}