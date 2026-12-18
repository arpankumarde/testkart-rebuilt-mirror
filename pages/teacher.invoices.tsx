import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Landmark, FileText } from "lucide-react";
import { CommissionInvoices } from "../components/CommissionInvoices";
import { BankDetailsDialog } from "../components/BankDetailsDialog";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { useTeacherBankDetailsQuery } from "../helpers/useTeacherBankDetails";
import { useBillingDetailsQuery } from "../helpers/useBillingDetails";
import { useAuth } from "../helpers/useAuth";
import styles from "./teacher.invoices.module.css";
import { TeacherInvoiceProfileDialog } from "../components/TeacherInvoiceProfileDialog";

function BankAndBillingPanel(){
  const bank=useTeacherBankDetailsQuery();
  const legacy=useBillingDetailsQuery();
  const {hash}=useLocation();
  const [open,setOpen]=useState(false);
  const details=bank.data;
  const [editing,setEditing]=useState(false);
  const invoiceReady=!!legacy.data?.invoiceReady;
  const oldBilling=legacy.data?.billingDetails;
  useEffect(()=>{
    if(hash==="#bank-and-billing"){
      const frame=requestAnimationFrame(()=>document.getElementById("bank-and-billing")?.scrollIntoView({block:"start"}));
      return ()=>cancelAnimationFrame(frame);
    }
  },[hash]);
  return <section id="bank-and-billing" className={styles.panel} aria-labelledby="bank-billing-title">
    <div className={styles.heading}>
      <div className={styles.headingCopy}>
        <div className={styles.icon}><Landmark size={21} aria-hidden="true"/></div>
        <div><h2 id="bank-billing-title">Bank &amp; billing details</h2><p>Confirm billing details for invoices. Verify a bank account to withdraw earnings.</p></div>
      </div>
      {!bank.isPending&&!bank.isError&&<Button variant={details?"outline":"primary"} disabled={legacy.isPending} onClick={()=>setOpen(true)}>{details?"Update bank details":"Add bank details"}</Button>}
    </div>
    {bank.isPending?<p role="status" className={styles.note}>Loading verification details…</p>:bank.isError?<div className={styles.notice}><p>Could not load your bank details.</p><Button variant="outline" size="sm" onClick={()=>bank.refetch()}>Retry</Button></div>:<>
      <div className={styles.statuses}>
        <span>Bank verification <Badge variant={details?.verificationStatus==="verified"?"success":"warning"}>{details?.verificationStatus==="verified"?"Verified":details?.verificationStatus==="pending"?"Pending review":details?.verificationStatus==="rejected"?"Rejected":"Not submitted"}</Badge></span>
        <span>Invoice details <Badge variant={invoiceReady?"success":"warning"}>{legacy.isPending?"Loading…":invoiceReady?"Ready":"Incomplete"}</Badge></span>
      </div>
      <div className={styles.summary}>
        {details&&<div><h3><Landmark size={16} aria-hidden="true"/> Payout account</h3><dl><dt>Account holder</dt><dd>{details.bankAccountHolderName}</dd><dt>Bank account</dt><dd>{details.bankName} · •••• {details.bankAccountNumber.slice(-4)}</dd><dt>IFSC</dt><dd>{details.bankIfscCode}</dd></dl></div>}
        <div><h3><FileText size={16} aria-hidden="true"/> Invoice details</h3>
          {invoiceReady && oldBilling && <dl><dt>Legal name</dt><dd>{oldBilling.name}</dd><dt>Billing address</dt><dd style={{whiteSpace:"pre-wrap"}}>{oldBilling.address}</dd><dt>GSTIN</dt><dd>{oldBilling.gstin||"Not registered"}</dd></dl>}
          {!legacy.data?.bankApproved && <Button variant="outline" size="sm" disabled={!legacy.isSuccess} onClick={()=>setEditing(true)}>{invoiceReady?"Edit invoice details":"Add invoice details"}</Button>}
          {legacy.isError&&<Button variant="ghost" onClick={()=>legacy.refetch()}>Retry loading billing details</Button>}
        </div>
      </div>
      {editing&&<TeacherInvoiceProfileDialog onClose={()=>setEditing(false)}/>} 
      {details?.verificationStatus==="rejected"&&details.rejectionReason&&<p className={styles.notice}>Rejection reason: {details.rejectionReason}</p>}
      <p className={styles.note}>Changes apply to future invoices. Previously issued invoices stay unchanged.</p>
      {details?.verificationStatus==="verified"&&<p className={styles.note}>Updated details are checked again. Payouts pause if they need a manual review.</p>}
    </>}
    <BankDetailsDialog open={open} onOpenChange={setOpen} existingDetails={details??null} legacyBillingDetails={oldBilling}/>
  </section>;
}

export default function TeacherInvoices(){
  const {authState}=useAuth();
  if(authState.type==="loading")return <p role="status">Loading invoices…</p>;
  if(authState.type!=="authenticated")return null;
  if(authState.user.teacherRole==="manager")return <p>Only the teacher account owner can manage bank details and invoices.</p>;
  return <CommissionInvoices identityPanel={<BankAndBillingPanel/>}/>;
}