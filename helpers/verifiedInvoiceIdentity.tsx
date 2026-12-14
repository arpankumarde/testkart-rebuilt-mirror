import type { BillingDetails } from "../endpoints/account/billing-details_GET.schema";
import { GST_STATE_CODES,isIndianState } from "./indianLocationsData";
export type InvoiceIdentityInput={invoiceLegalName:string|null;invoiceAddress:string|null;invoiceState:string|null;invoiceGstin:string|null;panNumber:string|null;invoiceEmail?:string|null;invoicePhone?:string|null};
export function validInvoiceIdentity(x:InvoiceIdentityInput){
 const state=x.invoiceState, name=x.invoiceLegalName?.trim(), address=x.invoiceAddress?.trim(), gstin=x.invoiceGstin?.trim().toUpperCase()||null;
 if(!name||name.length<2||!address||address.length<8||!isIndianState(state)||!x.panNumber||! /^[A-Z]{5}\d{4}[A-Z]$/.test(x.panNumber))return null;
 const stateCode=String(GST_STATE_CODES[state]).padStart(2,"0");
 if(gstin&&(!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/.test(gstin)||gstin.slice(0,2)!==stateCode||gstin.slice(2,12)!==x.panNumber))return null;
 return {name,address,state,stateCode,gstin,email:x.invoiceEmail?.trim()||"",phone:x.invoicePhone?.trim()||""};
}
export function verifiedInvoiceIdentity(x:(InvoiceIdentityInput&{verificationStatus:string;invoiceIdentityVerifiedAt:Date|null})|undefined|null){
 if(!x||x.verificationStatus!=="verified"||!x.invoiceIdentityVerifiedAt)return null;
 return validInvoiceIdentity(x);
}
// A bank-verification request cannot be approved if its mandatory billing or
// bank details are incomplete. GSTIN, UPI and billing contacts are optional.
export function hasCompleteTeacherBankVerification(x:InvoiceIdentityInput & {
 bankAccountHolderName:string|null;bankAccountNumber:string|null;bankIfscCode:string|null;bankName:string|null;panCardImageBase64:string|null;
}){
 const identity=validInvoiceIdentity(x);
 if(!identity||identity.name!==x.bankAccountHolderName?.trim())return false;
 return !!(x.bankAccountNumber?.trim()&&x.bankAccountNumber.trim().length>=5&&
   x.bankIfscCode&&/^[A-Z]{4}0[A-Z0-9]{6}$/.test(x.bankIfscCode)&&
   x.bankName&&x.bankName.trim().length>=2&&x.panCardImageBase64?.trim());
}
export function invoiceBillingDetails(x:NonNullable<ReturnType<typeof verifiedInvoiceIdentity>>):BillingDetails{
 return {name:x.name,address:x.address,state:x.state,gstin:x.gstin,country:"India",email:x.email,phone:x.phone};
}