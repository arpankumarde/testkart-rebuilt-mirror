import React,{useState} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import {Helmet} from "react-helmet";
import {Download,FileText,AlertCircle} from "lucide-react";
import {Button} from "./Button";
import {Badge} from "./Badge";
import {Input} from "./Input";
import {ConsolePageHeader} from "./ConsolePageHeader";
import {ConsoleListToolbar} from "./ConsoleListToolbar";
import {ConsoleListEmpty} from "./ConsoleListEmpty";
import {Dialog} from "./Dialog";
import {ConsoleDialogContent,ConsoleDialogHeader,ConsoleDialogBody} from "./ConsoleDialog";
import {listInvoices,issueInvoice,downloadInvoice} from "../helpers/commissionInvoiceApi";
import type {CommissionRow} from "../helpers/commissionInvoiceTypes";
import {toast} from "sonner";
import styles from "./CommissionInvoices.module.css";
import {InvoiceReconciliationPanel} from "./InvoiceReconciliationPanel";
const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);
const date=(value:string)=>new Date(value).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric"});
type View="issued"|"pending"|"subscriptions"|"creator-sales";
function ReviewDialog({row,onClose,onIssued}:{row:CommissionRow;onClose:()=>void;onIssued:()=>void}){
  const [sac,setSac]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const issue=useMutation({mutationFn:()=>issueInvoice({orderId:row.orderId,teacherId:row.teacherId,sac,reviewed:true,expectedCommissionPaise:row.commissionPaise,expectedBilling:JSON.stringify([row.billingName,row.billingAddress,row.billingState,row.billingGstin])}),onSuccess:r=>{toast.success("Issued "+r.invoiceNumber);onIssued();},onError:e=>toast.error(e.message)});
  return <Dialog open onOpenChange={open=>{if(!open&&!issue.isPending)onClose()}}><ConsoleDialogContent size="md"><ConsoleDialogHeader title="Review commission invoice" description={"Order #"+row.orderId+" · "+row.teacherName}/><ConsoleDialogBody>
    <div className={styles.review}>
      <dl><dt>Bill to</dt><dd>{row.billingName}</dd><dt>Address</dt><dd>{row.billingAddress}</dd><dt>Place of supply</dt><dd>{row.billingState}</dd><dt>GSTIN</dt><dd>{row.billingGstin||"Unregistered / not supplied"}</dd><dt>Sale amount</dt><dd>{money(row.grossPaise)}</dd><dt>Commission incl. GST</dt><dd>{money(row.commissionPaise)}</dd><dt>Teacher share before other adjustments</dt><dd>{money(row.grossPaise-row.commissionPaise)}</dd></dl>
      <label>Accountant-approved SAC<Input value={sac} placeholder="Six-digit service code" inputMode="numeric" maxLength={6} onChange={e=>setSac(e.target.value.replace(/\D/g,""))}/></label>
      <label className={styles.check}><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/><span>I confirm the supplier, recipient legal details, GST registration status, place of supply, 18% inclusive tax treatment, service classification, issue timing, and that separate e-invoicing is not required for this document.</span></label>
      <p className={styles.note}>Issuing assigns a permanent invoice number. It does not create another deduction or initiate a payment.</p>
      <Button disabled={!reviewed||sac.length!==6||issue.isPending} onClick={()=>issue.mutate()}>{issue.isPending?"Issuing…":"Issue tax invoice"}</Button>
    </div>
  </ConsoleDialogBody></ConsoleDialogContent></Dialog>;
}
export function CommissionInvoices({admin=false,identityPanel}:{admin?:boolean;identityPanel?:React.ReactNode}){
  const [view,setView]=useState<View>("issued");
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState<CommissionRow|null>(null);
  const [downloading,setDownloading]=useState<number|null>(null);
  const qc=useQueryClient();
  const query=useQuery({queryKey:["commissionInvoices",admin,view,page],queryFn:()=>listInvoices(admin,view,page)});
  const tabs=[{value:"issued",label:"Commission invoices"},...(admin?[{value:"pending",label:"Exceptions & review"}]:[{value:"subscriptions",label:"Subscription invoices"},{value:"creator-sales",label:"Customer invoices"}])];
  const download=async(id:number,number:string,subscription:boolean|"creator"=false)=>{setDownloading(id);try{await downloadInvoice(admin,id,number,subscription)}catch(e){toast.error(e instanceof Error?e.message:"Download failed")}finally{setDownloading(null)}};
  const data=query.data;
  return <div className={styles.page}>
    <Helmet><title>{admin?"Commission invoices - Testkart Admin":"Invoices - Testkart Teacher"}</title></Helmet>
    <ConsolePageHeader title={admin?"Commission invoices":"Invoices"}/>
    <p className={styles.intro}>{admin?"Eligible commission invoices are automatically issued on completed payments using verified teacher details. Review exceptions here.":"Invoices for your platform fees and subscription payments are issued automatically when payment is completed and your bank and billing details are verified."}</p>
    {!admin&&identityPanel}
    {admin&&<InvoiceReconciliationPanel/>}
    <div className={styles.notice}><FileText size={19}/><p>Platform commission is GST-inclusive. At 28%, a ₹1,000 sale has a ₹280 total fee, including GST. Existing sale-time rates are retained.</p></div>
    <ConsoleListToolbar tabs={tabs} value={view} onValueChange={v=>{setView(v as View);setPage(1)}} tabsLabel="Invoice type"/>
    {view==="pending"&&<p className={styles.note}>Eligible ordinary content sales, including historical orders. {admin?"Automatic issuance uses SAC 998599 and verified legal details. Incomplete or historical sales remain here for finance review.":"Invoices appear here until reviewed and issued by Testkart. Update legal invoice details in Bank details if needed."}</p>}
    {query.isPending?<p role="status" className={styles.note}>Loading invoices…</p>:query.isError?<ConsoleListEmpty tone="error" icon={<AlertCircle size={22}/>} title="Could not load invoices" description={query.error.message}><Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></ConsoleListEmpty>:(view==="subscriptions"||view==="creator-sales")?(data?.subscriptions?.length?<div className={styles.tableWrap}><table><thead><tr><th>Invoice</th><th>Date</th><th>Amount</th><th></th></tr></thead><tbody>{data.subscriptions.map(r=><tr key={r.id}><td>{r.invoiceNumber}</td><td>{date(r.date)}</td><td>{money(Math.round(r.amount*100))}</td><td><Button size="sm" variant="outline" disabled={downloading!==null} onClick={()=>download(r.id,r.invoiceNumber,view==="creator-sales"?"creator":true)}><Download size={15}/> PDF</Button></td></tr>)}</tbody></table></div>:<ConsoleListEmpty icon={<FileText size={24}/>} title={view==="creator-sales"?"No customer invoices":"No subscription invoices"} description={view==="creator-sales"?"Eligible documents issued on your behalf will appear here.":"Issued subscription invoices will appear here."}/>):data?.rows.length?<div className={styles.tableWrap}><table><thead><tr><th>Order / invoice</th>{admin&&<th>Teacher</th>}<th>Sale</th><th>Inclusive fee</th>{view==="issued"&&<th>GST included</th>}<th>Status</th><th>Action</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.teacherId+":"+r.orderId}><td><strong>{r.invoiceNumber||"#"+r.orderId}</strong><small>{date(r.issuedAt||r.soldAt)}{r.invoiceNumber?" · Order #"+r.orderId:""}</small></td>{admin&&<td>{r.teacherName}<small>#{r.teacherId}</small></td>}<td>{money(r.grossPaise)}</td><td>{money(r.commissionPaise)}</td>{view==="issued"&&<td>{money((r.cgstPaise??0)+(r.sgstPaise??0)+(r.igstPaise??0))}</td>}<td>{r.refundReview?<Badge variant="warning">Refund review</Badge>:r.invoiceId?<Badge variant="success">Issued</Badge>:r.billingReady?<Badge variant="secondary">Awaiting review</Badge>:<Badge variant="warning">Invoice identity verification needed</Badge>}</td><td>{r.invoiceId&&r.invoiceNumber?<Button size="sm" variant="outline" disabled={downloading!==null} onClick={()=>download(r.invoiceId!,r.invoiceNumber!)}><Download size={15}/> PDF</Button>:admin?<Button size="sm" variant="outline" disabled={!r.billingReady||Date.now()-new Date(r.soldAt).getTime()>30*86400000} onClick={()=>setSelected(r)}>{Date.now()-new Date(r.soldAt).getTime()>30*86400000?"Historical review":"Review"}</Button>:<span className={styles.note}>Not issued</span>}</td></tr>)}</tbody></table></div>:<ConsoleListEmpty icon={<FileText size={24}/>} title={view==="pending"?"No sales awaiting invoice":"No commission invoices yet"} description={view==="pending"?"Eligible paid sales will appear here.":"Eligible verified sales create invoices automatically."}/>}
    {(page>1||data?.hasMore)&&<div className={styles.pagination}><Button variant="outline" disabled={page===1||query.isFetching} onClick={()=>setPage(p=>p-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!data?.hasMore||query.isFetching} onClick={()=>setPage(p=>p+1)}>Next</Button></div>}
    {selected&&<ReviewDialog row={selected} onClose={()=>setSelected(null)} onIssued={()=>{setSelected(null);qc.invalidateQueries({queryKey:["commissionInvoices"]});setView("issued");setPage(1);}}/>}
  </div>;
}