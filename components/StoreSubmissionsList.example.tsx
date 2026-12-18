import React, { useState } from "react";
import type { StoreSubmission } from "../endpoints/admin/store-submissions/list_GET.schema";
import { StoreSubmissionSheet } from "./StoreSubmissionSheet";
import { StoreSubmissionsList } from "./StoreSubmissionsList";

const noSource = { trafficSource: null, utmSource: null, utmMedium: null, utmCampaign: null, referrerHost: null, landingPath: null };
const store = { handle: "example", name: "Example Coaching Centre" };

const SAMPLE: StoreSubmission[] = [
  {
    ...noSource,
    key: "form-1",
    kind: "form",
    createdAt: new Date("2026-12-29T09:30:00Z"),
    name: "Example Student",
    email: "student.one@example.com",
    phone: "9000000001",
    title: "NEET revision workshop registration",
    store,
    orderId: 1001,
    amount: 499,
    paymentStatus: "completed",
    trafficSource: "social",
    utmSource: "instagram",
    utmMedium: "paid_social",
    utmCampaign: "january_batch",
    landingPath: "/courses",
    client: {
      source: "web",
      platform: "mobile_web",
      deviceType: "mobile",
      osName: "Android",
      osVersion: "16",
      browserName: "Chrome",
      browserVersion: "143",
      deviceBrand: "Samsung",
      deviceModel: "SM-A146B",
      appVersion: null,
      screen: "412x915",
      referrer: "instagram",
      userAgent: "Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
      ip: "203.0.113.24",
    },
  },
  {
    ...noSource,
    key: "event-2",
    kind: "event",
    createdAt: new Date("2026-12-27T04:15:00Z"),
    name: "Sample Learner With A Longer Name",
    email: "a.much.longer.address.for.wrapping@example.com",
    phone: "9000000002",
    title: "Free doubt-clearing session",
    store,
    orderId: null,
    amount: 0,
    paymentStatus: null,
    client: null,
  },
  {
    ...noSource,
    key: "message-3",
    kind: "message",
    createdAt: new Date("2026-12-26T13:45:00Z"),
    name: "Test Visitor",
    email: "visitor@example.com",
    phone: null,
    title: null,
    store,
    orderId: null,
    amount: 0,
    paymentStatus: null,
    client: {
      source: "web",
      platform: "unknown",
      deviceType: "unknown",
      osName: null,
      osVersion: null,
      browserName: null,
      browserVersion: null,
      deviceBrand: null,
      deviceModel: null,
      appVersion: null,
      screen: null,
      referrer: null,
      userAgent: null,
      ip: "2001:db8:85a3:0:0:8a2e:370:7334",
    },
  },
];

export default function StoreSubmissionsListExample() {
  const [selected, setSelected] = useState<StoreSubmission | null>(null);
  return (
    <div style={{ padding: "1.5rem" }}>
      <StoreSubmissionsList rows={SAMPLE} onOpen={setSelected} />
      <StoreSubmissionSheet submission={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </div>
  );
}