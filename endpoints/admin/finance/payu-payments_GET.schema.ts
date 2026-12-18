import {schema as summary} from "./summary_GET.schema";
import {isCalendarDate} from "../../../helpers/istReporting";
export const schema=summary.refine(v=>v.period!=="custom"||!!(v.startDate&&v.endDate&&isCalendarDate(v.startDate)&&isCalendarDate(v.endDate)&&v.startDate<=v.endDate));
export type Payment={ref:string|null;gateway:string|null;amount:number;income:number|null;day:string};
export type OutputType={total:number;synced:string|null;count:number;fees:number;tax:number;gross:number;net:number|null};