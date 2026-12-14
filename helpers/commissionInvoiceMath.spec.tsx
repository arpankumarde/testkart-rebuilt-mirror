import { splitInclusiveCommission, indianFinancialYear, commissionInvoiceNumber } from "./commissionInvoiceMath";
describe("GST inclusive commission",()=>{
  it("does not add GST to the recorded 28% fee",()=>{
    const tax=splitInclusiveCommission(28000,false);
    expect(tax.taxablePaise).toBe(23729);
    expect(tax.igstPaise).toBe(4271);
    expect(tax.taxablePaise+tax.igstPaise).toBe(28000);
    expect(100000-28000).toBe(72000);
  });
  it("splits local GST and reconciles paise",()=>{
    const tax=splitInclusiveCommission(28000,true);
    expect(tax.igstPaise).toBe(0);
    expect(tax.cgstPaise+tax.sgstPaise+tax.taxablePaise).toBe(28000);
    expect(Math.abs(tax.cgstPaise-tax.sgstPaise)).toBeLessThanOrEqual(1);
  });
  it("rolls over at midnight April 1 in India",()=>{
    expect(indianFinancialYear(new Date("2027-03-31T18:29:59Z"))).toBe("2627");
    expect(indianFinancialYear(new Date("2027-03-31T18:30:00Z"))).toBe("2728");
    expect(commissionInvoiceNumber("2627",1)).toBe("TKC/2627/000001");
  });
  it("rejects invalid fees",()=>expect(()=>splitInclusiveCommission(0,false)).toThrow());
});
