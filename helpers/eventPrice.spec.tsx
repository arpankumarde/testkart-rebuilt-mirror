import {eventPrice,stripEventBanner} from "./eventPrice";
describe("Event fees",()=>{
 it("keeps free events free even after changing the fee",()=>{
  expect(eventPrice(false,"499")).toBe(0);
  expect(eventPrice(true,"499")).toBe(499);
  expect(eventPrice(true,"99.25")).toBe(99.25);
 });
 it("rejects invalid fees",()=>{
  for(const value of ["","0","-5","1e2","100000","49.999"])expect(eventPrice(true,value)).toBeNull();
 });
 it("removes an old payment link from the description",()=>{
  const original="<p>Workshop</p>";
  expect(stripEventBanner('<p data-event-checkout="1"><strong><a href="https://testkart.in/forms/sample">Register and pay ₹499</a></strong></p>'+original)).toBe(original);
  expect(stripEventBanner(original)).toBe(original);
 });
});