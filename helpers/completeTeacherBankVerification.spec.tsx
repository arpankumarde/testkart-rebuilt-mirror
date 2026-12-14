import {hasCompleteTeacherBankVerification} from "./verifiedInvoiceIdentity";
const details={invoiceLegalName:"Example Coaching",invoiceAddress:"12 Example Road, Noida",invoiceState:"Uttar Pradesh",invoiceGstin:null,panNumber:"ABCDE1234F",bankAccountHolderName:"Example Coaching",bankAccountNumber:"123456789",bankIfscCode:"ABCD0123456",bankName:"Example Bank",panCardImageBase64:"private/example"};
describe("teacher verification completeness",()=>{
 it("accepts a complete unregistered teacher",()=>expect(hasCompleteTeacherBankVerification(details)).toBe(true));
 it("requires a complete address and state",()=>{expect(hasCompleteTeacherBankVerification({...details,invoiceAddress:null})).toBe(false);expect(hasCompleteTeacherBankVerification({...details,invoiceState:null})).toBe(false)});
 it("requires matching legal and account-holder names",()=>expect(hasCompleteTeacherBankVerification({...details,invoiceLegalName:"Other Coaching"})).toBe(false));
 it("requires bank information and PAN document",()=>{expect(hasCompleteTeacherBankVerification({...details,panCardImageBase64:null})).toBe(false);expect(hasCompleteTeacherBankVerification({...details,bankAccountNumber:" "})).toBe(false)});
});