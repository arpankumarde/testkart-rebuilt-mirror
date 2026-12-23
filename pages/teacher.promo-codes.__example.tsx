import { defineScreens, pending } from "@floot/examples";
import type { OutputType as Session } from "../endpoints/auth/session_GET.schema";
import type { OutputType as PromoList } from "../endpoints/teacher/promo-codes/list_GET.schema";

const session: Session = {
  user: {
    id: 1001,
    email: "teacher@example.com",
    displayName: "Example Academy",
    avatarUrl: null,
    role: "teacher",
    teacherRole: "owner",
    mobileNumber: "9000000000",
    mobileVerified: true,
    emailVerified: true,
    onboardingCompleted: true,
    currentOccupation: "teacher",
  },
  impersonatorAdminId: 1,
};

const day = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number) => new Date(Date.now() + days * day);

const code = (row: Partial<PromoList["promoCodes"][number]>): PromoList["promoCodes"][number] => ({
  id: 1,
  code: "EXAMPLE20",
  description: null,
  discountType: "percentage",
  discountValue: "20",
  appliesTo: "all",
  recurringScope: null,
  targetItemIds: null,
  minPurchaseAmount: null,
  maxDiscountAmount: null,
  usageLimit: null,
  usageCount: 4,
  perUserLimit: null,
  validFrom: daysFromNow(-60),
  validUntil: daysFromNow(31),
  isActive: true,
  isPublic: true,
  createdByTeacherId: 1001,
  createdByAdminId: null,
  createdAt: daysFromNow(-60),
  updatedAt: daysFromNow(-1),
  ...row,
});

const access = { allowed: true, planBaseName: "Starter" as const, limit: null, used: 2 };

const codes: PromoList = {
  promoCodes: [
    code({}),
    code({ id: 2, code: "OLDLONG10", discountValue: "10", validUntil: daysFromNow(900) }),
    code({ id: 3, code: "NOEND15", discountValue: "15", isActive: false, validUntil: null }),
  ],
  total: 3,
  access,
  slots: access,
};

export default defineScreens({
  backend: {
    "auth/session_GET": session,
    "teacher/promo-codes/list_GET": codes,
    "teacher/promo-codes/create_POST": code({ id: 4 }),
    "teacher/promo-codes/update_POST": code({}),
    "teacher/courses_GET": pending,
    "teacher/store_GET": pending,
    "teacher/dashboard/overview_GET": pending,
    "teacher/creator-bonus/status_GET": pending,
    "teacher/live-teaching/status_GET": pending,
    "masterclasses/list_GET": pending,
  },
  screens: [
    { title: "Codes" },
    { title: "No codes", backend: { "teacher/promo-codes/list_GET": { ...codes, promoCodes: [], total: 0 } } },
  ],
});
