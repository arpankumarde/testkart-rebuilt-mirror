import {matchPayuCosts} from "./matchPayuCosts";
const p={ref:"sale",gateway:null,amount:10000,income:2800,day:"2026-12-31"};
const e={id:"42",ref:"sale",date:"2027-01-02",action:"capture",status:"captured",amount:100,fees:2,tax:.36,extraFee:1,extraTax:.18,net:97.64,cgst:0,sgst:0,igst:.36};
describe("PayU payment date reconciliation",()=>{
  it("counts a later capture once including tax",()=>{
    expect(matchPayuCosts([p],[e,e])).toEqual({count:1,fees:200,tax:36,gross:10000,net:2564});
  });
  it("rejects mismatches, refunds and adjustments",()=>{
    for(const change of [{ref:"other"},{amount:99},{action:"refund"},{action:"ADJ_debit"},{status:"failed"}])
      expect(matchPayuCosts([p],[{...e,...change}]).count).toBe(0);
  });
  it("rejects ambiguous captures and duplicate local references",()=>{
    expect(matchPayuCosts([p,p],[e]).count).toBe(0);
    expect(matchPayuCosts([p],[e,{...e,id:"43"}]).count).toBe(0);
  });
  it("excludes missing matches and suppresses incomplete income",()=>{
    expect(matchPayuCosts([p,{...p,ref:"other"}],[e]).net).toBe(2564);
    expect(matchPayuCosts([{...p,income:null}],[e]).net).toBeNull();
  });
});