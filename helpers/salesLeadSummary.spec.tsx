import {leadTitle,leadSignals,shortDevice} from "./salesLeadSummary";
import {getFollowUpStatus,followUpDay} from "./adminSalesUtils";
const lead={displayName:"User_1234",email:"test@example.com",academyName:"Test Academy",userId:12,preferredCallDate:null,source:"signup" as const,enquirySources:["White-label"],onboardingTags:["Marketplace","App lead","Hot lead"]};
describe("Sales pipeline summary",()=>{
 it("uses an academy when the display name is generated",()=>{
   expect(leadTitle(lead)).toBe("Test Academy");
   expect(leadTitle({...lead,displayName:"A Teacher"})).toBe("A Teacher");
 });
 it("keeps priority visible and retains other interests",()=>{
   expect(leadSignals({...lead,preferredCallDate:"2026-01-04"})).toEqual(["Hot lead","Demo","White-label","Marketplace","App lead"]);
   expect(leadSignals({...lead,enquirySources:null,onboardingTags:null})).toEqual([]);
 });
 it("compacts a long device label",()=>{
   expect(shortDevice("desktop · Apple · Mac · macOS · Chrome 158 (Sign-in)")).toBe("Desktop · macOS");
   expect(shortDevice(null)).toBe("");
 });
 it("keeps calendar dates stable and omits invented times",()=>{
   expect(followUpDay(new Date(2032,5,11))).toBe("2032-06-11T12:00:00.000Z");
   expect(getFollowUpStatus("2000-01-12").status).toBe("overdue");
   expect(getFollowUpStatus("2000-01-12").label.includes(":")).toBe(false);
 });
});