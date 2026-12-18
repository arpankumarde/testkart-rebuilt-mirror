import {responseCsv} from "./teachFormCsv";
import type {Submission} from "./teachForms";
const r:Submission={id:"ref",created:"2026-12-27T19:30:00Z",fields:[{id:"q",label:"School",kind:"short",options:[],required:true}],answers:{q:'A, "B"\nC'},status:"Paid",order:123,amount:499};
describe("Form export",()=>{
 it("keeps IST dates, Unicode, quotes, newlines and the original question labels",()=>{
  const csv=responseCsv([r,{...r,fields:[{...r.fields[0],label:"नाम"}],answers:{q:"देवी"}}]);
  expect(csv).toContain('"School","नाम"');
  expect(csv).toContain('2026-12-28 01:00:00');
  expect(csv).toContain('"A, ""B""\nC",""');
  expect(csv).toContain('"","देवी"');
  expect(csv).toContain('"Paid","499.00","123"');
 });
 it("handles duplicate labels, multiple answers and spreadsheet formula input",()=>{
  const f={...r.fields[0],label:"=X"};
  const csv=responseCsv([{...r,fields:[f,{...f,id:"b"}],answers:{q:"  =1+1",b:["one","two"]}}]);
  expect(csv).toContain("'=X (2)");
  expect(csv).toContain("'  =1+1");
  expect(csv).toContain("one; two");
 });
 it("exports beyond the inbox page size",()=>{
  const csv=responseCsv(Array.from({length:43},(_,i)=>({...r,id:"response-"+i})));
  expect(csv.match(/"response-/g)?.length).toBe(43);
 });
});