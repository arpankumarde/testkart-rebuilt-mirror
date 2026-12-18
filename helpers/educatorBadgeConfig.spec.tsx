import { badgeProgress } from "./educatorBadgeConfig";
describe("Educator badge progress",()=>{
 for(const [n,name] of [[0,undefined],[4,undefined],[5,"Rising"],[24,"Rising"],[25,"Rising"],[74,"Rising"],[75,"Popular"],[499,"Popular"],[500,"Star"],[2499,"Star"],[2500,"Elite"]] as const){
  it("resolves "+n+" students",()=>expect(badgeProgress(n,n).current?.name).toBe(name));
 }
 it("uses total rather than tier-relative progress",()=>expect(badgeProgress(7,7).next?.min).toBe(75));
 it("keeps an unlocked level after a refund",()=>{
  expect(badgeProgress(4,5).current?.name).toBe("Rising");
  expect(badgeProgress(4,5).next?.min).toBe(75);
 });
 it("does not unlock on a refund before threshold",()=>expect(badgeProgress(3,4).current).toBeUndefined());
 it("ends progress at Elite",()=>expect(badgeProgress(2300,2500).next).toBeUndefined());
});