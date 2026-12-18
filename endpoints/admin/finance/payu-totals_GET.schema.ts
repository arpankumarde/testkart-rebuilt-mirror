import {schema as summary} from "./summary_GET.schema";
import {isCalendarDate} from "../../../helpers/istReporting";
export const schema=summary.refine(v=>v.period!=="custom"||!!(v.startDate&&v.endDate&&isCalendarDate(v.startDate)&&isCalendarDate(v.endDate)&&v.startDate<=v.endDate));
export type OutputType={net:number;deductions:number;partial:boolean};