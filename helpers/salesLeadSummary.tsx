import type { SalesContactView } from "../endpoints/admin/sales/contacts_GET.schema";
type Lead=Pick<SalesContactView,"enquirySources"|"onboardingTags"|"source"|"preferredCallDate"|"displayName"|"academyName"|"email"|"userId">;
export function leadTitle(c:Lead){
 const label=c.displayName?.trim();
 if(label&&!/^user[_ #.-]*\d+$/i.test(label))return label;
 return c.academyName?.trim()||c.email?.split("@")[0]||label||"Website enquiry";
}
export function leadSignals(c:Lead){
 const tags=c.onboardingTags??[];
 return [...new Set([...(tags.includes("Hot lead")?["Hot lead"]:[]),...(c.source==="demo_request"||c.preferredCallDate?["Demo"]:[]),...c.enquirySources??[],...tags])];
}
export function shortDevice(device?:string|null){
 if(!device)return "";
 const [type,...rest]=device.split(" · ");
 const os=rest.find(v=>/^(macOS|Android|iOS|iPadOS|Windows|Linux|Chrome OS)/i.test(v));
 return [type[0]?.toUpperCase()+type.slice(1),os].filter(Boolean).join(" · ").replace(/ \([^)]+\)$/,"");
}