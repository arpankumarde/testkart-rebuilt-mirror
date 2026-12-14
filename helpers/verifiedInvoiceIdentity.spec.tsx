import { validInvoiceIdentity,verifiedInvoiceIdentity,invoiceBillingDetails } from "./verifiedInvoiceIdentity";
const bank={invoiceLegalName:"Example Learning",invoiceAddress:"Example Business Address",invoiceState:"Uttar Pradesh",invoiceGstin:"09ABCDE1234F1Z5",panNumber:"ABCDE1234F",verificationStatus:"verified",invoiceIdentityVerifiedAt:new Date()};
describe("verified invoice identity",()=>{
 it("matches GSTIN against the verified PAN and state",()=>expect(verifiedInvoiceIdentity(bank)?.name).toBe("Example Learning"));
 it("rejects mismatched PAN and state",()=>{expect(validInvoiceIdentity({...bank,panNumber:"ABCDX1234F"})).toBeNull();expect(validInvoiceIdentity({...bank,invoiceState:"Bihar"})).toBeNull()});
 it("requires independent invoice approval and verified bank account",()=>{expect(verifiedInvoiceIdentity({...bank,invoiceIdentityVerifiedAt:null})).toBeNull();expect(verifiedInvoiceIdentity({...bank,verificationStatus:"pending"})).toBeNull()});
 it("supports unregistered teachers without disclosing PAN",()=>{const b=invoiceBillingDetails(verifiedInvoiceIdentity({...bank,invoiceGstin:null})!);expect(b.gstin).toBeNull();expect(JSON.stringify(b)).not.toContain(bank.panNumber)});
});