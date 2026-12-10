import { useState } from "react";
import { Example } from "@floot/examples";
import { TeacherPlanCompareDialog, type PlanCompareColumn } from "./TeacherPlanCompareDialog";
import type { SellableCycle } from "../helpers/subscriptionCycle";

const noop = () => undefined;

const columns: PlanCompareColumn[] = [
  {
    tier: "Free",
    tag: "Your plan",
    price: "₹0",
    pricePeriod: "forever",
    priceNote: "No card needed",
    fee: 28,
    isCurrent: true,
    isFeatured: false,
    action: { label: "Your current plan", disabled: true },
  },
  {
    tier: "Starter",
    tag: "Recommended",
    price: "₹299",
    pricePeriod: "/month",
    priceNote: "First month ₹1, then ₹897/quarter",
    hasOffer: true,
    fee: 25,
    isCurrent: false,
    isFeatured: true,
    action: { label: "Start for ₹1", onClick: noop },
  },
  {
    tier: "Individual",
    tag: "Best value",
    price: "₹1,999",
    pricePeriod: "/month",
    priceNote: "First month ₹199, then ₹5,997/quarter",
    hasOffer: true,
    fee: 20,
    isCurrent: false,
    isFeatured: false,
    action: { label: "Start for ₹199", onClick: noop },
  },
  {
    tier: "Business",
    tag: "Custom",
    price: "Custom",
    priceNote: "Priced for your institute",
    fee: null,
    isCurrent: false,
    isFeatured: false,
    action: { label: "Apply for Business", onClick: noop },
  },
];

const Demo = () => {
  const [cycle, setCycle] = useState<SellableCycle>("quarterly");
  return (
    <TeacherPlanCompareDialog open onOpenChange={noop} columns={columns} cycle={cycle} onCycleChange={setCycle} />
  );
};

export default function Showcase() {
  return (
    <>
      <h1>TeacherPlanCompareDialog</h1>
      <p>The Compare plans modal on Fees and billing, for a teacher on Free with the first month offers.</p>
      <Example title="Teacher on Free" fullBleed>
        <Demo />
      </Example>
    </>
  );
}
