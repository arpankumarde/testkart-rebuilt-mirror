import { schema, toVerifiedBankSubmission } from "../endpoints/teacher/bank-details/add_POST.schema";
import {schema as approvalSchema} from "../endpoints/admin/bank-details/verify_POST.schema";
const example={invoiceLegalName:"Example Coaching",invoiceAddressLine1:"12 Example Road",invoiceAddressLine2:"Sector 1",invoiceCity:"Noida",invoicePinCode:"201301",invoiceState:"Uttar Pradesh",invoiceGstRegistration:"unregistered",invoiceGstin:"",invoiceEmail:"billing@example.com",invoicePhone:"1234567890",bankAccountHolderName:"Example Coaching",bankAccountNumber:"123456789",bankIfscCode:"ABCD0123456",bankName:"Example Bank",upiId:"",panNumber:"ABCDE1234F",panCardImageBase64:"https://example.com/document"};
describe("combined teacher bank and billing verification",()=>{
 it("accepts a complete verification request without GSTIN",()=>expect(schema.safeParse(example).success).toBe(true));
 it("rejects missing or whitespace-only billing addresses",()=>{
  expect(schema.safeParse({...example,invoiceAddressLine1:undefined}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceAddressLine1:"     "}).success).toBe(false);
 });
 it("requires a state and a legal name",()=>{
  expect(schema.safeParse({...example,invoiceState:""}).success).toBe(false);
  expect(schema.safeParse({...example,bankAccountHolderName:" "}).success).toBe(false);
 });
 it("derives the immutable invoice legal name from the account holder",()=>{
  const result=toVerifiedBankSubmission({...example,invoiceLegalName:"Different Name",bankAccountHolderName:"  Example Coaching  "});
  expect(result.invoiceLegalName).toBe("Example Coaching");
  expect(result.bankAccountHolderName).toBe(result.invoiceLegalName);
 });
 it("rejects GSTIN mismatches and permits optional contact details",()=>{
  expect(schema.safeParse({...example,invoiceGstRegistration:"registered",invoiceGstin:"10ABCDE1234F1Z5"}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceEmail:"",invoicePhone:""}).success).toBe(true);
 });
 it("validates a structured address and stores a formatted invoice address",()=>{
  expect(schema.safeParse({...example,invoicePinCode:"012345"}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceCity:""}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceAddressLine2:""}).success).toBe(true);
  expect(toVerifiedBankSubmission(example).invoiceAddress).toBe("12 Example Road\nSector 1\nNoida, Uttar Pradesh - 201301\nINDIA");
 });
 it("requires GSTIN for registered businesses and a registration declaration",()=>{
  expect(schema.safeParse({...example,invoiceGstRegistration:""}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceGstRegistration:"registered"}).success).toBe(false);
  expect(schema.safeParse({...example,invoiceGstRegistration:"registered",invoiceGstin:"09ABCDE1234F1Z5"}).success).toBe(true);
 });
 it("does not allow approval of bank details without confirming billing review",()=>{
  expect(approvalSchema.safeParse({teacherId:1,status:"verified",invoiceIdentityVerified:true}).success).toBe(true);
  expect(approvalSchema.safeParse({teacherId:1,status:"verified",invoiceIdentityVerified:false}).success).toBe(false);
  expect(approvalSchema.safeParse({teacherId:1,status:"verified"}).success).toBe(false);
  expect(approvalSchema.safeParse({teacherId:1,status:"rejected",rejectionReason:"Incomplete details"}).success).toBe(true);
 });
});