import {saveStatement,importMissing} from "./payuLedger";
import {istCalendarDate,shiftCalendarDate} from "./istReporting";
export async function payuDailyReport(){
  const today=istCalendarDate();
  await saveStatement(shiftCalendarDate(today,-3),shiftCalendarDate(today,-1));
  await importMissing(6);
}