import { diverseTestIds } from "./diverseTestIds";
describe("Popular test series",()=>{
 const rows=Array.from({length:1200},(_,i)=>({id:i+1,teacherId:Math.floor(i/10)+1}));
 const ids=diverseTestIds(rows);
 it("respects cumulative limits, even across page boundaries",()=>{
  for(const [end,cap] of [[12,1],[50,2],[100,3],[500,6]]){
   const counts=new Map<number,number>();
   for(const id of ids.slice(0,end)){
    const t=rows[id-1].teacherId;
    counts.set(t,(counts.get(t)??0)+1);
   }
   expect(Math.max(...counts.values())).toBe(cap);
  }
  expect(ids.slice(0,13)).toEqual([1,11,21,31,41,51,61,71,81,91,101,111,2]);
 });
 it("keeps every result exactly once and restores popularity after 500",()=>{
  const pages=Array.from({length:100},(_,p)=>ids.slice(p*12,p*12+12)).flat();
  expect([...pages].sort((a,b)=>a-b)).toEqual(rows.map(r=>r.id));
  expect(ids.slice(500)).toEqual([...ids.slice(500)].sort((a,b)=>a-b));
 });
 it("relaxes when teachers run out without losing results",()=>{
  expect(diverseTestIds([])).toEqual([]);
  expect(diverseTestIds(rows.slice(0,10))).toEqual(rows.slice(0,10).map(r=>r.id));
  expect(diverseTestIds(rows.slice(0,20)).slice(0,6)).toEqual([1,11,2,12,3,13]);
 });
});