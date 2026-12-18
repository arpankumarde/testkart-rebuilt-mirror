// Input is already sorted by popularity, with id as a stable final tie-breaker.
// Deferred tests retain that order for the next pass, including the uncapped tail.
const limits = [[12,1],[50,2],[100,3],[500,6]] as const;
type Candidate = {id:number; teacherId:number|null};
export function diverseTestIds(ranked:readonly Candidate[]):number[]{
 const counts=new Map<number,number>();
 const result:number[]=[];
 let pending=ranked;
 for(const [end,cap] of limits){
  const deferred:Candidate[]=[];
  for(const test of pending){
   const key=test.teacherId ?? -test.id;
   const n=counts.get(key)??0;
   if(result.length<end && n<cap){
    result.push(test.id);
    counts.set(key,n+1);
   }else deferred.push(test);
  }
  // If a tier cannot fill, immediately allow the next tier's extra slots.
  pending=deferred;
  if(!pending.length)break;
 }
 for(const test of pending)result.push(test.id);
 return result;
}