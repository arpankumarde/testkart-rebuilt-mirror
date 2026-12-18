import React,{useState} from "react";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription } from "./Dialog";
import { Input } from "./Input";
import { Button } from "./Button";
import { Select,SelectTrigger,SelectContent,SelectValue,SelectItem } from "./Select";
import { useAuth } from "../helpers/useAuth";
import { useBillingDetailsQuery } from "../helpers/useBillingDetails";
import { INDIAN_STATES } from "../helpers/indianLocationsData";
import { schema,saveInvoiceProfile } from "../endpoints/account/invoice-profile_POST.schema";
import styles from "./TeacherInvoiceProfileDialog.module.css";

export const TeacherInvoiceProfileDialog=({onClose}:{onClose?:()=>void})=>{
  const {logout}=useAuth();
  const query=useBillingDetailsQuery();
  const saved=query.data?.billingDetails;
  const [state,setState]=useState(saved?.state||"");
  const [registration,setRegistration]=useState(saved?.gstin?"registered":query.data?.invoiceReady?"unregistered":"");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();
    const fields=new FormData(e.currentTarget);
    const parsed=schema.safeParse({legalName:fields.get("legalName"),lineOne:fields.get("lineOne"),lineTwo:fields.get("lineTwo"),city:fields.get("city"),pinCode:fields.get("pinCode"),state,registration,gstin:fields.get("gstin")||"",confirmed:fields.has("confirmed")});
    if(!parsed.success){setError(parsed.error.issues[0].message);return;}
    setBusy(true);setError("");
    try{
      await saveInvoiceProfile(parsed.data);
      const refreshed=await query.refetch();
      if(!refreshed.data?.invoiceReady)throw new Error("Unable to confirm the saved details. Refresh the page to retry.");
      onClose?.();
    }catch(err){setError(err instanceof Error?err.message:"Could not save details.");}
    finally{setBusy(false);}
  }
  return <Dialog open onOpenChange={v=>{if(!v&&!busy)onClose?.();}}>
    <DialogContent className={styles.dialog} hideCloseButton={!onClose||busy} onEscapeKeyDown={e=>{if(!onClose||busy)e.preventDefault()}} onInteractOutside={e=>e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>Set up your invoice details</DialogTitle>
        <DialogDescription>Use your full legal name or registered business name. This name and address appear on invoices, including those your students receive. Bank verification is only needed for withdrawals.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className={styles.form}>
        <label>Full legal name or registered business name<Input required name="legalName" maxLength={200} autoComplete="name" defaultValue={saved?.name}/></label>
        <label>Building and street<Input name="lineOne" required autoComplete="address-line1" maxLength={300} defaultValue={saved?.lineOne??saved?.address} placeholder="Flat, shop or plot number, building and street"/></label>
        <label>Locality or landmark (optional)<Input name="lineTwo" maxLength={200} autoComplete="address-line2" defaultValue={saved?.lineTwo}/></label>
        <div className={styles.grid}>
          <label>City or district<Input name="city" required maxLength={100} autoComplete="address-level2" defaultValue={saved?.city}/></label>
          <div className={styles.field}><label htmlFor="profile-state">State or union territory</label>
            <Select value={state||undefined} onValueChange={setState}><SelectTrigger id="profile-state"><SelectValue placeholder="Select state"/></SelectTrigger>
            <SelectContent>{INDIAN_STATES.map(v=><SelectItem value={v} key={v}>{v}</SelectItem>)}</SelectContent></Select>
          </div>
          <label>PIN code<Input name="pinCode" required maxLength={6} inputMode="numeric" autoComplete="postal-code" defaultValue={saved?.pinCode} placeholder="6 digits"/></label>
          <label>Country<Input value="INDIA" readOnly/></label>
        </div>
        <div className={styles.field}><label htmlFor="profile-registration">Are you registered for GST?</label>
          <Select value={registration||undefined} onValueChange={setRegistration}><SelectTrigger id="profile-registration"><SelectValue placeholder="Select registration status"/></SelectTrigger>
            <SelectContent><SelectItem value="registered">Yes, GST registered</SelectItem><SelectItem value="unregistered">No, unregistered</SelectItem></SelectContent>
          </Select>
        </div>
        {registration==="registered"&&<label>GSTIN<Input name="gstin" required maxLength={15} defaultValue={saved?.gstin||""} placeholder="15-character GSTIN"/></label>}
        <label className={styles.confirm}><input type="checkbox" name="confirmed" required/>I confirm that these details are correct for my invoices.</label>
        {error&&<div role="alert" className={styles.error}>{error}</div>}
        <div className={styles.actions}>
          <Button type="button" variant="ghost" disabled={busy} onClick={()=>onClose?onClose():logout()}>{onClose?"Cancel":"Log out"}</Button>
          <Button type="submit" disabled={busy}>{busy?"Saving…":onClose?"Save details":"Save and continue"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
};