import React,{useState,useEffect} from "react";
import { Helmet } from "react-helmet";
import { useQuery,useQueryClient } from "@tanstack/react-query";
import { Link2,MousePointerClick,ShoppingBag,Clock,Copy,BookOpen,Search,ChevronLeft,ChevronRight,ChevronDown,Gift,Check,FileText,Video,ClipboardCheck,Package } from "lucide-react";
import { toast } from "sonner";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Tabs,TabsList,TabsTrigger,TabsContent } from "../components/Tabs";
import { Collapsible,CollapsibleTrigger,CollapsibleContent } from "../components/Collapsible";
import { postStudentAffiliateLink } from "../endpoints/student/affiliate/link_POST.schema";
import { getStudentAffiliateDashboard } from "../endpoints/student/affiliate/dashboard_GET.schema";
import { getStudentAffiliateRewards } from "../endpoints/student/affiliate/rewards_GET.schema";
import { AFFILIATE_RATE_PERCENT } from "../helpers/affiliateRate";
import { Link } from "react-router-dom";
import type { AffiliateKind,AffiliateProduct } from "../helpers/affiliateCatalogue";
import styles from "./student.affiliate.module.css";
const money=(n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2}).format(n);
const labels:Record<string,string>={all:"All products",course:"Courses",notes:"Study notes",test:"Mock tests",bundle:"Bundles","live-course":"Live courses"};
const categories=Object.keys(labels) as ("all"|AffiliateKind)[];
function ProductThumbnail({product}:{product:AffiliateProduct}){
 const [failed,setFailed]=useState(false);
 const Icon={notes:FileText,course:BookOpen,test:ClipboardCheck,bundle:Package,"live-course":Video}[product.kind];
 return <div className={styles.thumb} data-kind={product.kind} aria-hidden="true">
  {product.kind!=="notes"&&product.thumbnail&&!failed?<img src={product.thumbnail} alt="" loading="lazy" onError={()=>setFailed(true)}/>:<Icon size={23}/>}
 </div>;
}
export function AffiliateDashboard({role}:{role:"student"|"teacher"}){
 const client=useQueryClient();
 const [search,setSearch]=useState("");
 const [q,setQ]=useState("");
 const [kind,setKind]=useState<"all"|AffiliateKind>("all");
 const [page,setPage]=useState(1);
 const [tab,setTab]=useState("explore");
 const [copying,setCopying]=useState("");
 const [copied,setCopied]=useState("");
 const [fallback,setFallback]=useState("");
 useEffect(()=>{const timer=setTimeout(()=>{setQ(search.trim());setPage(1)},250);return()=>clearTimeout(timer)},[search]);
 const query=useQuery({queryKey:[role+"-affiliate",q,kind,page],queryFn:()=>getStudentAffiliateDashboard({q,kind,page}),staleTime:15000});
 const data=query.data;
 const rewardQuery=useQuery({queryKey:[role+"-affiliate-rewards"],queryFn:getStudentAffiliateRewards,staleTime:15000});
 const rewards=rewardQuery.data;
 const totals=data?.totals;
 const conversion=totals?.clicks?((totals.orders/totals.clicks)*100).toFixed(1)+"%":"0%";
 async function copyLink(product:AffiliateProduct){
   const key=product.kind+":"+product.id;
   setCopying(key);setFallback("");
   try{
    const pending=postStudentAffiliateLink({kind:product.kind,id:product.id});
    let early:Promise<void>|undefined;
    if(typeof ClipboardItem!=="undefined"&&navigator.clipboard?.write){
     try{early=navigator.clipboard.write([new ClipboardItem({"text/plain":pending.then(r=>new Blob([r.url],{type:"text/plain"}))})]);early.catch(()=>{});}catch{}
    }
    const result=await pending;
    try{
     if(early) await early;else await navigator.clipboard.writeText(result.url);
     setCopied(key);toast.success("Affiliate link copied!");
    }catch{
     try{await navigator.clipboard.writeText(result.url);setCopied(key);toast.success("Affiliate link copied!");}
     catch{setFallback(result.url);toast.info("Link generated. Copy it below.");}
    }
    await client.invalidateQueries({queryKey:[role+"-affiliate"]});
   }catch(e){toast.error(e instanceof Error?e.message:"Could not generate link");}
   finally{setCopying("");}
 }
 async function copyExisting(url:string){try{await navigator.clipboard.writeText(url);toast.success("Affiliate link copied!")}catch{setFallback(url)}}
 const cards=[{label:"Link clicks",value:totals?.clicks,icon:MousePointerClick},{label:"Qualifying orders",value:totals?.orders,icon:ShoppingBag},{label:"Conversion rate",value:totals?conversion:undefined,icon:Check},{label:"Active links",value:totals?.activeLinks,icon:Link2},{label:"Approved rewards",value:rewards?money(rewards.pending):undefined,icon:Clock},{label:"Credited rewards",value:rewards?money(rewards.credited):undefined,icon:Gift}];
 return <div className={styles.page}>
  <Helmet><title>Affiliate Program | Testkart</title></Helmet>
  <ConsolePageHeader title="Affiliate Program" description={role==="teacher"?"Recommend other teachers’ educational materials and track referrals.":"Share educational products with friends and track your referrals."}/>
  <section className={styles.hero}><div className={styles.heroIcon}><Gift size={26}/></div><div><h2>{role==="teacher"?"Recommend educational products from other teachers":"Refer educational products, earn learning credits"}</h2><p>Receive {AFFILIATE_RATE_PERCENT}% of Testkart's platform share on qualifying paid purchases made through your links. You don't need to buy anything to participate.</p><small>{role==="teacher"?"Your own products are excluded. Credited affiliate earnings are shown separately in your teacher wallet and can be withdrawn after adult eligibility and bank verification; they cannot fund prizes.":"Participation is optional. Rewards are non-transferable education credits, not cash."} Approved rewards credit after 7 days if no refund request is raised by the student or teacher. Live courses credit 7 days after completion.</small></div><Button variant="secondary" onClick={()=>{setTab("explore");document.getElementById("affiliate-catalogue")?.scrollIntoView({behavior:"smooth"})}}>Explore products</Button></section>
  <Collapsible className={styles.guide}><CollapsibleTrigger className={styles.guideTrigger}><span>How you can earn</span><ChevronDown size={18} aria-hidden="true"/></CollapsibleTrigger><CollapsibleContent className={styles.guideContent}><div className={styles.guideHead}><p>Recommend products when they are genuinely useful to the person receiving your link.</p></div>
   <div className={styles.steps}>
    <div className={styles.step}><BookOpen size={22}/><h3>Choose a product</h3><p>{role==="teacher"?"Search other teachers’ paid courses, notes, mock tests and more. Your products are excluded.":"Search paid courses, notes, mock tests and more. No purchase required."}</p></div>
    <div className={styles.step}><Copy size={22}/><h3>Copy your affiliate link</h3><p>Your unique referral link is copied automatically. Share it with interested learners and disclose your reward.</p></div>
    <div className={styles.step}><ShoppingBag size={22}/><h3>Qualifying purchase</h3><p>When a student buys that product through your link within 30 days, we track the order. Self-referrals do not qualify.</p></div>
    <div className={styles.step}><Gift size={22}/><h3>{role==="teacher"?"Track approved rewards":"Receive learning credits"}</h3><p>After a qualifying payment, your reward is approved. It credits automatically after 7 days, or 7 days after live course completion, provided no refund request is recorded.</p></div>
   </div>
   <div className={styles.example}><div><h3>Example reward</h3><p>Illustrative calculation; actual platform fees and discounts vary.</p></div><dl><div><dt>Paid order</dt><dd>₹1,000</dd></div><div><dt>Testkart share (example 20%)</dt><dd>₹200</dd></div><div><dt>Your reward ({AFFILIATE_RATE_PERCENT}% of ₹200)</dt><dd className={styles.rewardAmount}>{money(200*AFFILIATE_RATE_PERCENT/100)}</dd></div></dl></div>
  </CollapsibleContent></Collapsible>
  <div className={styles.metrics}>{cards.map(({label,value,icon:Icon})=><div className={styles.metric} key={label}><Icon size={19}/><span>{label}</span><strong>{value??"—"}</strong></div>)}</div>
  {query.isError&&<div role="alert" className={styles.error}>Could not load affiliate data. <Button variant="outline" onClick={()=>query.refetch()}>Try again</Button></div>}
  {fallback&&<div className={styles.fallback}><label htmlFor="affiliate-copy">Your referral link</label><Input id="affiliate-copy" readOnly value={fallback} onFocus={e=>e.currentTarget.select()}/><Button onClick={()=>copyExisting(fallback)}>Copy link</Button></div>}
  <div id="affiliate-catalogue"><Tabs value={tab} onValueChange={setTab}>
   <TabsList className={styles.tabs}><TabsTrigger value="explore">Explore products</TabsTrigger><TabsTrigger value="links">My referral links</TabsTrigger><TabsTrigger value="rewards">Rewards</TabsTrigger></TabsList>
   <TabsContent value="explore">
    <div className={styles.search}><Search size={19}/><Input aria-label="Search products by title, exam or teacher" placeholder="Search products, exams or teachers..." value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/></div>
    <div className={styles.filters}>{categories.map(c=><Button key={c} variant={kind===c?"primary":"outline"} size="sm" onClick={()=>{setKind(c);setPage(1)}}>{labels[c]}</Button>)}</div>
    <div className={styles.catalogueHeading}><h2>{q?"Search results":kind==="all"?"Popular products":"Popular "+labels[kind].toLowerCase()}</h2><span>{q?"Title matches, then popularity":"Ranked by paid purchases in the last 30 days"}</span></div>
    {query.isFetching&&!data?<p className={styles.empty}>Loading catalogue…</p>:data?.products.length?<div className={styles.catalogue}>{data.products.map(product=>{
      const key=product.kind+":"+product.id;
      return <article className={styles.product} key={key}><ProductThumbnail product={product}/><div className={styles.productBody}><span className={styles.kind}>{labels[product.kind]}</span><h3 title={product.title}>{product.title}</h3><p title={product.teacher+(product.exam?" · "+product.exam:"")}>{product.teacher}{product.exam?" · "+product.exam:""}</p><div className={styles.productFoot}><strong>{money(product.price)}</strong><Button size="sm" variant="outline" disabled={!!copying} aria-label={`Copy affiliate link for ${product.title}`} onClick={()=>copyLink(product)}>{copied===key?<Check size={14}/>:<Copy size={14}/>} {copying===key?"Copying…":copied===key?"Copied":"Copy link"}</Button></div></div></article>;
    })}</div>:!query.isError&&<p className={styles.empty}>No eligible products found. Try another search or category.</p>}
    <div className={styles.pagination}><Button variant="outline" size="sm" disabled={page===1||query.isFetching} onClick={()=>setPage(v=>v-1)}><ChevronLeft size={16}/> Previous</Button><span>Page {page}</span><Button variant="outline" size="sm" disabled={!data?.hasMore||query.isFetching} onClick={()=>setPage(v=>v+1)}>Next <ChevronRight size={16}/></Button></div>
   </TabsContent>
   <TabsContent value="links"><h2>My referral links</h2>{data?.links.length?<div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Clicks</th><th>Orders</th><th>Estimated reward</th><th>Link</th></tr></thead><tbody>{data.links.map(l=><tr key={l.code}><td><strong>{l.title}</strong><small>{labels[l.kind]}</small></td><td>{l.clicks}</td><td>{l.orders}</td><td>{money(l.estimatedReward)}</td><td><Button size="sm" variant="outline" onClick={()=>copyExisting(l.url)}><Copy size={15}/> Copy</Button></td></tr>)}</tbody></table></div>:<div className={styles.empty}>Your links will appear here once you copy a product link.<br/><Button variant="outline" onClick={()=>setTab("explore")}>Find products</Button></div>}</TabsContent>
   <TabsContent value="rewards"><h2>Affiliate rewards</h2><div className={styles.rewardBox}><strong>{rewards?money(rewards.credited):"—"}</strong><span>{role==="teacher"?"Credited affiliate rewards":"Credited education rewards"}</span><p>Approved, awaiting credit: {rewards?money(rewards.pending):"—"} · Reversed: {rewards?money(rewards.reversed):"—"}. Approved rewards are recorded after 7 days if no refund request is raised by the purchasing student or teacher. For live courses, the 7-day period starts after completion. Refunds or recorded refund requests void associated rewards. {role==="teacher"?"Credited affiliate earnings appear separately in the existing teacher wallet. Verified adult teachers may withdraw them through the existing manual payout process. They cannot fund prizes.":"These credits are shown separately in your wallet; redemption is not yet available and credits cannot be transferred or withdrawn."}</p><Button variant="outline" asChild><Link to={role==="teacher"?"/teacher/earnings":"/student/wallet"}>{role==="teacher"?"View earnings":"View wallet"}</Link></Button></div>
    {rewardQuery.isError?<p role="alert">Unable to load rewards. <Button variant="outline" onClick={()=>rewardQuery.refetch()}>Retry</Button></p>:rewards?.history.length?<div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Purchase date</th><th>Reward</th><th>Status</th></tr></thead><tbody>{rewards.history.map(r=><tr key={r.orderId}><td>{r.title}</td><td>{new Date(r.paidAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td>{money(r.amount)}</td><td><span className={styles.rewardStatus} data-status={r.status}>{r.status==="pending"?"Approved":r.status==="credited"?"Credited":"Reversed"}</span></td></tr>)}</tbody></table></div>:<p className={styles.empty}>{rewardQuery.isLoading?"Loading rewards…":"No qualifying purchases yet."}</p>}
   </TabsContent>
  </Tabs></div>
 </div>;
}
export default function AffiliatePage(){return <AffiliateDashboard role="student"/>;}