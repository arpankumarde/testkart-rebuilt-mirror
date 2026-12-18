import {normalizeSettlement,combineSettlements,difference} from "./payuSettlementData";
import {schema} from "../endpoints/admin/orders/payu-settlements_GET.schema";
const base={settlementId:"12345678901234567890",utrNumber:"0001",settlementCompletedDate:"2026-12-01 11:20:00",settlementAmount:"70.64"};
describe("PayU settlement reports",()=>{
  it("counts settlement totals once while combining split transaction pages",()=>{
    const payment={action:"capture",transactionAmount:"100",totalProcessingFee:"2",totalServiceTax:"0.36",token:"private"};
    const rows=combineSettlements([
      normalizeSettlement({...base,transaction:[payment]}),
      normalizeSettlement({...base,transaction:[{action:"refund",transactionAmount:"-25"},{action:"ADJ_debit",transactionAmount:"2"}]})
    ]);
    expect(rows.length).toBe(1);
    expect(rows[0].gross).toBe(100);
    expect(rows[0].refund).toBe(25);
    expect(rows[0].adjustment).toBe(-2);
    expect(difference(rows[0])).toBe(0);
    expect(JSON.stringify(rows).includes("private")).toBeFalse();
  });
  it("respects reported totals and surfaces unexplained differences",()=>{
    const row=normalizeSettlement({...base,transactionAmount:"100",refundAmount:"25",serviceFee:"2",serviceTax:"0.36",adjustmentAmount:"-2",transaction:[]});
    expect(difference(row)).toBe(0);
    expect(difference({...row,net:70})).toBe(-0.64);
  });
  it("refuses invalid and oversize dates",()=>{
    expect(schema.safeParse({from:"2026-01-01",to:"2026-01-03",page:1}).success).toBeTrue();
    expect(schema.safeParse({from:"2026-01-01",to:"2026-01-04",page:1}).success).toBeFalse();
  });
});