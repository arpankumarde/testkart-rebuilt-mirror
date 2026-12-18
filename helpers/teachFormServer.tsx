import {getEducationFeeAgreementView} from "./educationFeeAgreementView";
import {getTeacherPlatformFee} from "./getTeacherPlatformFee";
import {getTeacherPlanBaseName} from "./teacherPlanAccess";
import {yearlyPlan} from "./yearlyTeacherCatalogue";
import {StoreRefusal,loadStoreOverview} from "./teacherStore";
import {ZodError} from "zod";
export const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export function failure(e:unknown){
 if(e instanceof StoreRefusal)return reply({error:e.message},e.status);
 if(e instanceof ZodError)return reply({error:e.issues[0]?.message||"Check the fields."},400);
 if(e instanceof Error&&e.name==="NotAuthenticatedError")return reply({error:"Please sign in."},401);
 return reply({error:"Could not process the form. Please try again."},500);
}
export async function live(id:number){
 const {store}=await loadStoreOverview(id);
 if(store?.state!=="live")throw new StoreRefusal("This website is currently unavailable.",403);
 return store;
}
export async function readBody(request:Request){
 if(!request.headers.get("content-type")?.includes("application/json"))throw new StoreRefusal("Expected JSON.",400);
 const body=await request.text();
 if(body.length>200000)throw new StoreRefusal("Please shorten the form.",413);
 return JSON.parse(body);
}
/** The rate the teacher pays on their own website's sales: their agreed rate, else Business's website rate, else their plan's fee. */
export async function formFee(teacher:number,executor?:Parameters<typeof getEducationFeeAgreementView>[1]){
 const agreement=await getEducationFeeAgreementView(teacher,executor);
 const agreed=agreement?.status==="active"?agreement.websiteAppRate:null;
 const business=agreed==null&&await getTeacherPlanBaseName(teacher,executor)==="Business";
 const rate=agreed??(business?yearlyPlan("Business")?.brandedFee:await getTeacherPlatformFee(teacher,executor));
 if(rate==null||!Number.isFinite(rate)||rate<0||rate>100)throw new StoreRefusal("Form fee unavailable.",409);
 return rate;
}