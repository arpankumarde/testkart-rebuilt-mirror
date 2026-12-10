import React,{ useState } from "react";
import { Helmet } from "react-helmet";
import { useQuery } from "@tanstack/react-query";
import { Gift,Users,MousePointerClick,ShoppingBag,Link2,Clock,Wallet,Undo2,TrendingUp,RefreshCw } from "lucide-react";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { Button } from "../components/Button";
import { Tabs,TabsContent,TabsList,TabsTrigger } from "../components/Tabs";
import { getAdminAffiliateDashboard } from "../endpoints/admin/affiliates/dashboard_GET.schema";
import { AFFILIATE_RATE_PERCENT } from "../helpers/affiliateRate";
import styles from "./admin.affiliates.module.css";
const money=(v:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2}).format(v);
const ranges=[["7d","7 days"],["30d","30 days"],["90d","90 days"],["all","All time"]] as const;
const kinds:Record<string,string>={course:"Courses",notes:"Study notes",test:"Mock tests",bundle:"Bundles","live-course":"Live courses"};
function AffiliateIdentity({displayName,ownerRole,studentId}:{displayName:string|null;ownerRole:"teacher"|"student";studentId:number}){return <div className={styles.identity}><strong>{displayName?.trim() || "Name unavailable"}</strong><span>{ownerRole==="teacher"?"Teacher":"Student"} #{studentId}</span></div>;}
export default function AdminAffiliates(){
 const [range,setRange]=useState<"7d"|"30d"|"90d"|"all">("30d");
 const [role,setRole]=useState<"all"|"student"|"teacher">("all");
 const query=useQuery({queryKey:["admin-affiliate",range,role],queryFn:()=>getAdminAffiliateDashboard({range,role}),staleTime:15000});
 const data=query.data,s=data?.summary;
 const metrics=[
  {label:"Participating affiliates",value:s?.participants,icon:Users},
  {label:"New referral links",value:s?.newLinks,icon:Link2},
  {label:"Tracked clicks",value:s?.clicks,icon:MousePointerClick},
  {label:"Qualifying orders",value:s?.orders,icon:ShoppingBag},
  {label:"Eligible platform share",value:s?money(s.platformShare):undefined,icon:TrendingUp},
  {label:"Share after rewards",value:s?money(s.remainingShare):undefined,icon:Wallet},
  {label:"Approved rewards",value:s?money(s.pending):undefined,icon:Clock},
  {label:"Credited affiliate rewards",value:s?money(s.credited):undefined,icon:Gift},
  {label:"Reversed rewards",value:s?money(s.reversed):undefined,icon:Undo2},
 ];
 return <div className={styles.page}><Helmet><title>Affiliates | Testkart Admin</title></Helmet>
  <ConsolePageHeader title="Affiliate program" description="Track educational product referrals, qualifying orders and reward liabilities."><Button variant="outline" size="sm" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16}/> Refresh</Button></ConsolePageHeader>
  <section className={styles.banner}><div><strong>{AFFILIATE_RATE_PERCENT}% of eligible Testkart platform share</strong><p>Paid educational products only · 30-day attribution · 7-day refund hold · self-referrals excluded</p></div><span>Tracked rewards</span></section>
  <div className={styles.ranges} aria-label="Reporting range">{ranges.map(([value,label])=><Button key={value} variant={range===value?"primary":"outline"} size="sm" onClick={()=>setRange(value)}>{label}</Button>)}</div>
  <div className={styles.ranges} aria-label="Affiliate account type">{(["all","student","teacher"] as const).map(value=><Button key={value} variant={role===value?"primary":"outline"} size="sm" onClick={()=>setRole(value)}>{value==="all"?"All affiliates":value==="student"?"Students":"Teachers"}</Button>)}</div>
  {query.isError&&<div role="alert" className={styles.empty}>Could not load affiliate reporting. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></div>}
  <div className={styles.metrics}>{metrics.map(({label,value,icon:Icon})=><div className={styles.metric} key={label}><Icon size={19}/><span>{label}</span><strong>{value??"—"}</strong></div>)}</div>
  <p className={styles.note}>Activity uses link creation, click and purchase dates respectively. Reward statuses are current; share after rewards is an estimate before other costs, not profit.</p>
  <Tabs defaultValue="affiliates"><TabsList className={styles.tabs}><TabsTrigger value="affiliates">Affiliates</TabsTrigger><TabsTrigger value="products">Products</TabsTrigger><TabsTrigger value="rewards">Reward history</TabsTrigger></TabsList>
   <TabsContent value="affiliates"><h2>Affiliate activity</h2><p className={styles.note}>Up to 50 affiliates by qualifying orders and clicks. Affiliate account names and IDs are shown; buyer details are not exposed.</p>{data?.affiliates.length?<div className={styles.tableWrap}><table><thead><tr><th>Affiliate</th><th>New links</th><th>Clicks</th><th>Orders</th><th>Approved (awaiting credit)</th><th>Credited</th></tr></thead><tbody>{data.affiliates.map(a=><tr key={a.ownerRole+":"+a.studentId}><td><AffiliateIdentity {...a}/></td><td>{a.links}</td><td>{a.clicks}</td><td>{a.orders}</td><td>{money(a.pending)}</td><td>{money(a.credited)}</td></tr>)}</tbody></table></div>:<p className={styles.empty}>{query.isLoading?"Loading activity…":"No affiliate activity in this period."}</p>}</TabsContent>
   <TabsContent value="products"><h2>Referred products</h2><p className={styles.note}>Up to 50 products by qualifying orders and clicks.</p>{data?.products.length?<div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Category</th><th>New links</th><th>Clicks</th><th>Orders</th><th>Rewards</th></tr></thead><tbody>{data.products.map(a=><tr key={a.kind+":"+a.productId}><td>{a.title}</td><td>{kinds[a.kind]??a.kind}</td><td>{a.links}</td><td>{a.clicks}</td><td>{a.orders}</td><td>{money(a.rewards)}</td></tr>)}</tbody></table></div>:<p className={styles.empty}>{query.isLoading?"Loading activity…":"No referred products in this period."}</p>}</TabsContent>
   <TabsContent value="rewards"><h2>Recent reward activity</h2><p className={styles.note}>Latest 100 reward records. Approved rewards await the 7-day refund hold (after completion for live courses). Recorded refund requests and refunded purchases reverse associated rewards.</p>{data?.recent.length?<div className={styles.tableWrap}><table><thead><tr><th>Order</th><th>Affiliate</th><th>Product</th><th>Paid date</th><th>Reward</th><th>Status</th></tr></thead><tbody>{data.recent.map(r=><tr key={r.orderId}><td>#{r.orderId}</td><td><AffiliateIdentity {...r}/></td><td>{r.title}</td><td>{new Date(r.paidAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{money(r.amount)}</td><td><span className={styles.status} data-status={r.status}>{r.status==="pending"?"Approved":r.status==="credited"?"Credited":"Reversed"}</span></td></tr>)}</tbody></table></div>:<p className={styles.empty}>{query.isLoading?"Loading rewards…":"No reward records in this period."}</p>}</TabsContent>
  </Tabs>
 </div>;
}