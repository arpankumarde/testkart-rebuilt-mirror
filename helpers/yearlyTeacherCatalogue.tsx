import { PLAN_LIMITS, type PlanTier } from "./planLimits";

export const YEARLY_CATALOGUE = [
  { tier: "Free", price: 0, fee: 28, brandedFee: null, storageGb: 25, freeZoom: false, drm: false, description: "Start selling your teaching content.", features: ["50 published items of each product type", "25 GB storage", "Paid live classes", "50 AI questions per day", "Product expiry and variable pricing", "Email support"] },
  { tier: "Starter", price: 2990, fee: 25, brandedFee: null, storageGb: 100, freeZoom: false, drm: false, description: "Grow without product limits.", features: ["Unlimited published products and promo codes", "100 GB storage", "Paid live classes", "Student contact details", "300 AI questions per day", "Verified teacher badge and priority support"] },
  { tier: "Business", price: 19990, fee: 20, brandedFee: 10, storageGb: 300, freeZoom: true, drm: true, description: "Build your own education brand.", features: ["Unlimited published products and promo codes", "300 GB storage", "Branded website and mobile app", "Free Zoom classes and video DRM protection", "Student contact details", "1,000 AI questions per day", "Verified teacher badge and dedicated support"] },
] as const;
export const yearlyPlan = (tier: PlanTier) => YEARLY_CATALOGUE.find(p => p.tier === tier);
export const formatYearlyPrice = (price: number) => "₹" + price.toLocaleString("en-IN");
export const priceComparisonRows = [
  { label: "Marketplace fee", value: (p: typeof YEARLY_CATALOGUE[number]) => p.fee + "%" },
  { label: "You keep on every ₹100", value: (p: typeof YEARLY_CATALOGUE[number]) => "₹" + (100 - p.fee) },
  { label: "Branded website and mobile app", value: (p: typeof YEARLY_CATALOGUE[number]) => p.tier === "Business" ? "Included" : "—" },
  { label: "Branded website and app fee", value: (p: typeof YEARLY_CATALOGUE[number]) => p.brandedFee === null ? "—" : p.brandedFee + "%" },
  { label: "You keep on branded sales", value: (p: typeof YEARLY_CATALOGUE[number]) => p.brandedFee === null ? "—" : "₹" + (100 - p.brandedFee) },
  ...(["testSeries","course","studyNote","bundle"] as const).map((kind,i) => ({label:["Published test series","Published courses","Published study notes","Published bundles"][i],value:(p:typeof YEARLY_CATALOGUE[number]) => String(PLAN_LIMITS[p.tier].publish[kind] ?? "Unlimited")})),
  { label: "Bulk question upload", value: () => "Included" },
  { label: "Sales and student analytics", value: () => "Included" },
  { label: "Active promo codes", value: (p: typeof YEARLY_CATALOGUE[number]) => String(PLAN_LIMITS[p.tier].activePromoCodes ?? "Unlimited") },
  { label: "Paid live classes", value: () => "Included" },
  { label: "Free live classes via Zoom", value: (p: typeof YEARLY_CATALOGUE[number]) => p.freeZoom ? "Included" : "—" },
  { label: "Student data", value: (p: typeof YEARLY_CATALOGUE[number]) => PLAN_LIMITS[p.tier].studentContacts ? "Included" : "—" },
  { label: "Storage allowance", value: (p: typeof YEARLY_CATALOGUE[number]) => p.storageGb + " GB" },
  { label: "Video DRM protection", value: (p: typeof YEARLY_CATALOGUE[number]) => p.drm ? "Included" : "—" },
  { label: "AI questions per day", value: (p: typeof YEARLY_CATALOGUE[number]) => String(PLAN_LIMITS[p.tier].aiQuestionsPerDay ?? "Unlimited") },
  { label: "Product expiry and variable pricing", value: () => "Included" },
  { label: "MCP", value: () => "Included" },
  { label: "Verified teacher badge", value: (p: typeof YEARLY_CATALOGUE[number]) => PLAN_LIMITS[p.tier].verifiedBadge ? "Included" : "—" },
  { label: "Support", value: (p: typeof YEARLY_CATALOGUE[number]) => PLAN_LIMITS[p.tier].support },
];