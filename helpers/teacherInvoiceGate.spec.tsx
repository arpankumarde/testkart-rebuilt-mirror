import {needsTeacherInvoiceProfile} from "./teacherInvoiceGate";
import {schema,profileAddress} from "../endpoints/account/invoice-profile_POST.schema";
const profile={legalName:"Example Teacher",lineOne:"42 Example Road",lineTwo:"Sector 1",city:"Noida",pinCode:"201301",state:"Uttar Pradesh",registration:"unregistered",gstin:"",confirmed:true};
describe("Teacher billing at signup",()=>{
 it("requires a complete profile even when new teachers have saved a state",()=>{
   const base={owner:true,ready:false,required:true,hasState:true};
   expect(needsTeacherInvoiceProfile(base)).toBe(true);
   expect(needsTeacherInvoiceProfile({...base,ready:true})).toBe(false);
   expect(needsTeacherInvoiceProfile({...base,owner:false})).toBe(false);
   expect(needsTeacherInvoiceProfile({...base,required:false})).toBe(false);
   expect(needsTeacherInvoiceProfile({...base,required:false,hasState:false})).toBe(true);
 });
 it("accepts a confirmed full address without any bank details",()=>{
   expect(profileAddress(schema.parse(profile))).toBe("42 Example Road\nSector 1\nNoida, Uttar Pradesh - 201301\nINDIA");
   for(const invalid of [{legalName:" "},{lineOne:" "},{city:""},{pinCode:"12345"},{state:""},{confirmed:false},{registration:"registered"}]){
     expect(schema.safeParse({...profile,...invalid}).success).toBe(false);
   }
 });
 it("checks GST registration and state",()=>{
   const gstin="09ABCDE1234F1Z9";
   const registered={...profile,registration:"registered",gstin};
   expect(schema.safeParse(registered).success).toBe(true);
   expect(schema.safeParse({...profile,gstin}).success).toBe(false);
   expect(schema.safeParse({...registered,state:"Bihar"}).success).toBe(false);
 });
});