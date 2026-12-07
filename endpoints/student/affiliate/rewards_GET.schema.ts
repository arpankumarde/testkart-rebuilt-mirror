import superjson from "superjson";
export type RewardRow={orderId:number;title:string;paidAt:string;amount:number;status:"pending"|"credited"|"reversed"};
export type OutputType={credited:number;pending:number;reversed:number;history:RewardRow[]};
export async function getStudentAffiliateRewards():Promise<OutputType>{
 const res=await fetch("/_api/student/affiliate/rewards",{cache:"no-store"});
 const data=superjson.parse<OutputType & {error?:string}>(await res.text());
 if(!res.ok)throw new Error(data.error||"Could not load affiliate rewards");
 return data;
}