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

function BankAndBillingPanel(){
  const bank=useTeacherBankDetailsQuery();
  const legacy=useBillingDetailsQuery();
  const {hash}=useLocation();
  const [open,setOpen]=useState(false);
  const details=bank.data;
  const invoiceReady=details?.verificationStatus==="verified" && !!details.invoiceIdentityVerifiedAt;
  const hasBilling=!!(details?.invoiceLegalName && details.invoiceAddress && details.invoiceState);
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
        <div><h2 id="bank-billing-title">Bank &amp; billing details</h2><p>One verification request for your payout account and legal invoice details.</p></div>
      </div>
      {!bank.isPending&&!bank.isError&&<Button variant={details?"outline":"primary"} disabled={legacy.isPending} onClick={()=>setOpen(true)}>{details?"Update details":"Add bank & billing details"}</Button>}
    </div>
    {bank.isPending?<p role="status" className={styles.note}>Loading verification details…</p>:bank.isError?<div className={styles.notice}><p>Could not load your bank details.</p><Button variant="outline" size="sm" onClick={()=>bank.refetch()}>Retry</Button></div>:<>
      <div className={styles.statuses}>
        <span>Bank &amp; billing verification <Badge variant={invoiceReady?"success":"warning"}>{invoiceReady?"Verified":details?.verificationStatus==="verified"?"Bank verified · billing review pending":details?.verificationStatus==="pending"?"Pending review":details?.verificationStatus==="rejected"?"Rejected":"Not submitted"}</Badge></span>
      </div>
      {details&&<div className={styles.summary}>
        <div><h3><Landmark size={16} aria-hidden="true"/> Payout account</h3><dl><dt>Account holder</dt><dd>{details.bankAccountHolderName}</dd><dt>Bank account</dt><dd>{details.bankName} · •••• {details.bankAccountNumber.slice(-4)}</dd><dt>IFSC</dt><dd>{details.bankIfscCode}</dd></dl></div>
        <div><h3><FileText size={16} aria-hidden="true"/> Invoice identity</h3><dl><dt>Legal name</dt><dd>{details.invoiceLegalName||"Not submitted"}</dd><dt>Billing address</dt><dd style={{whiteSpace:"pre-wrap"}}>{details.invoiceAddress||"Not submitted"}{!details.invoiceAddressLine1&&details.invoiceState?", "+details.invoiceState:""}</dd><dt>GSTIN</dt><dd>{details.invoiceGstin||"Not supplied"}</dd></dl></div>
      </div>}
      {details?.verificationStatus==="rejected"&&details.rejectionReason&&<p className={styles.notice}>Rejection reason: {details.rejectionReason}</p>}
      {!invoiceReady&&<p className={styles.note}>{details?.verificationStatus==="verified"?"Your bank verification remains approved. Our team needs to complete the existing billing review; you do not need to resubmit your details.":<>{oldBilling&&!hasBilling?"Your previously saved billing details will be pre-filled for review. ":""}Complete the legal name, PAN, building and street, city, state and PIN code to submit. GSTIN is required if registered. New invoice details are used after approval.</>}</p>}
      {details?.verificationStatus==="verified"&&<p className={styles.note}>Updating details submits a new verification request and may temporarily pause payouts until approved.</p>}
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