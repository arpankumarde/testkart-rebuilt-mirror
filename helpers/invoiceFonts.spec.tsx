import {invoiceDay,invoiceRuns} from "./invoiceFonts";
describe("Invoice rendering",()=>{
 it("distinguishes payment from later issue in India",()=>{
  expect(invoiceDay("2026-11-28T07:35:01.533Z")).toBe("28/11/2026");
  expect(invoiceDay("2026-12-28T05:59:28.159Z")).toBe("28/12/2026");
 });
 it("rolls the day at IST midnight",()=>{
  expect(invoiceDay("2026-11-28T18:30:00Z")).toBe("29/11/2026");
  expect(invoiceDay(null)).toBe("Unavailable");
 });
 it("preserves Hindi conjuncts and mixed address text",()=>{
  const address="वार्ड 9, श्रीगंगानगर, Rajasthan";
  const runs=invoiceRuns(address);
  expect(runs.map(r=>r.text).join("")).toBe(address);
  expect(runs.find(r=>r.text==="श्रीगंगानगर")?.font).toBe("Mukta");
  expect(runs[runs.length-1].font).toBe("Roboto");
 });
});