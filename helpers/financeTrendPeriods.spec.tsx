import {periods,comparableGrowth} from './financeTrendPeriods';
import type {Month} from '../endpoints/admin/finance/trends_GET.schema';
function row(month:string,products=100,mrr=10):Month{
 return {month,products,subscriptions:20,sponsorship:5,refunds:7,purchases:2,mrr,paid:1,renewing:1,missing:0,introductory:0,expiring:0};
}
describe('Finance trend periods',()=>{
 it('counts every channel once and reports refunds separately',()=>{
  const p=periods([row('2026-01',10.15),row('2026-02',20.25),row('2026-03',30.40,45),row('2026-04')],'QoQ');
  expect(p[0].total).toBeCloseTo(135.8,2);
  expect(p[0].purchases).toBe(6);
  expect(p[0].refunds).toBe(21);
  expect(p[0].mrr).toBe(45);
  expect(p[1].partial).toBeTrue();
 });
 it('ignores incomplete months and skips zero denominators',()=>{
  const months=[row('2026-01'),row('2026-02',225),row('2026-03')];
  expect(comparableGrowth(months,'MoM')?.change).toBe(100);
  expect(periods(months,'MoM')[2].growth).toBeNull();
  expect(comparableGrowth([{...months[0],products:0,subscriptions:0,sponsorship:0},...months.slice(1)],'MoM')).toBeNull();
 });
 it('matches prior-year months when there is no full prior year',()=>{
  const rows=Array.from({length:15},(_,j)=>row(new Date(Date.UTC(2025,9+j,1)).toISOString().slice(0,7),j>=12?225:100));
  expect(comparableGrowth(rows,'YoY')?.change).toBe(100);
  expect(periods(rows,'YoY')[1].growth).toBeNull();
 });
 it('compares completed quarters only',()=>{
  const rows=Array.from({length:7},(_,i)=>row('2026-0'+(i+1),i<3?100:225));
  expect(comparableGrowth(rows,'QoQ')?.change).toBe(100);
 });
});