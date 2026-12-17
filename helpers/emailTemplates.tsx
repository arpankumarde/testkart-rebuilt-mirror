import {
  escapeEmailHtml as esc,
  formatEmailDate as formatIstDate,
  formatEmailDateTime as formatIstDateTime,
  formatEmailRupees as rupees,
  getBrandedEmailHtml,
  type EmailAccent,
  type EmailTone,
} from "./emailBaseTemplate";
import { withStoreLinks, type StoreEmailBrand } from "./storeEmailBrand";

const ORDER_ITEM_LABELS: Record<"course" | "test" | "bundle" | "digital_product", string> = {
  course: "Course",
  test: "Test series",
  bundle: "Bundle",
  digital_product: "Study notes",
};

// --- Types ---

export type OrderDetails = {
  orderId: number | string;
  totalAmount: number;
  items: {
    title: string;
    price: number;
    type: "course" | "test" | "bundle" | "digital_product";
  }[];
  date: Date;
};

export type EmailTemplateResult = {
  subject: string;
  html: string;
  text: string;
};

// --- Templates ---

export const welcomeStudent = (
  displayName: string,
  email: string
): EmailTemplateResult => {
  const subject = "Welcome to Testkart";
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "Your account is ready. Pick your exam and take a mock test.",
    eyebrow: "Welcome",
    heading: `Welcome, ${esc(displayName)}`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Your Testkart account is ready.</p>
      <p style="margin:0;">Pick your exam, take a mock test and see where you stand.</p>
    `,
    ctaLabel: "Go to my dashboard",
    ctaUrl: "https://testkart.in/student/dashboard",
    campaign: "student_welcome",
    studentAppPromo: true,
  });

  return {
    subject,
    html,
    text: `Welcome to Testkart, ${displayName}. Your account is ready. Pick your exam and take a mock test: https://testkart.in/student/dashboard`,
  };
};

export const orderConfirmation = (
  orderDetails: OrderDetails,
  store?: StoreEmailBrand | null
): EmailTemplateResult => {
  const subject = `Your ${store?.name ?? "Testkart"} order #${orderDetails.orderId} is confirmed`;

  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "Everything in this order is ready in your dashboard.",
    eyebrow: "Order confirmed",
    accent: "success",
    heading: "Thanks, your order is confirmed",
    subheading: `Order #${orderDetails.orderId} &middot; ${formatIstDate(orderDetails.date)}`,
    bodyHtml: `<p style="margin:0;">Everything in this order is ready in your dashboard.</p>`,
    table: [
      ...orderDetails.items.map((item) => ({
        label: `<span style="color:#21283B;font-weight:600;">${esc(item.title)}</span><br><span style="font-size:12px;">${ORDER_ITEM_LABELS[item.type]}</span>`,
        value: item.price > 0 ? rupees(item.price) : "Free",
      })),
      { label: "Total", value: rupees(orderDetails.totalAmount), emphasize: true },
    ],
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/student/dashboard",
    campaign: "student_order_confirmation",
    studentAppPromo: true,
    store,
  });

  return {
    subject,
    html,
    text: withStoreLinks(`Your order #${orderDetails.orderId} for ${rupees(orderDetails.totalAmount)} is confirmed. Everything in it is ready at https://testkart.in/student/dashboard`, store),
  };
};

export const testEnrollment = (
  studentName: string,
  testName: string,
  teacherName: string,
  store?: StoreEmailBrand | null
): EmailTemplateResult => {
  const subject = `You're enrolled: ${testName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "Your test series is in your account. Start whenever you're ready.",
    eyebrow: "Test series",
    tone: "blue",
    heading: "Your test series is ready",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
      <p style="margin:0;"><strong>${esc(testName)}</strong> by ${esc(teacherName)} is now in your account. Start with the first test whenever you're ready.</p>
    `,
    ctaLabel: "Start practising",
    ctaUrl: "https://testkart.in/student/tests",
    campaign: "student_test_enrollment",
    studentAppPromo: true,
    store,
  });

  return {
    subject,
    html,
    text: withStoreLinks(`Hi ${studentName}, "${testName}" by ${teacherName} is now in your account. Start practising at https://testkart.in/student/tests`, store),
  };
};

export const courseEnrollment = (
  studentName: string,
  courseName: string,
  teacherName: string,
  store?: StoreEmailBrand | null
): EmailTemplateResult => {
  const subject = `You're enrolled: ${courseName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "Your course is in your account. Start with the first lesson.",
    eyebrow: "Course",
    tone: "lavender",
    heading: "Your course is ready",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
      <p style="margin:0;"><strong>${esc(courseName)}</strong> by ${esc(teacherName)} is now in your account. Start with the first lesson whenever you're ready.</p>
    `,
    ctaLabel: "Start learning",
    ctaUrl: "https://testkart.in/student/courses",
    campaign: "student_course_enrollment",
    studentAppPromo: true,
    store,
  });

  return {
    subject,
    html,
    text: withStoreLinks(`Hi ${studentName}, "${courseName}" by ${teacherName} is now in your account. Start learning at https://testkart.in/student/courses`, store),
  };
};

export const bundleEnrollment = (
  studentName: string,
  bundleName: string,
  teacherName: string
): EmailTemplateResult => {
  const subject = `Your bundle is unlocked: ${bundleName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "Everything in your bundle is in your account.",
    eyebrow: "Bundle",
    tone: "sage",
    heading: "Your bundle is unlocked",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
      <p style="margin:0;"><strong>${esc(bundleName)}</strong> by ${esc(teacherName)} is now in your account, with every course and test it includes.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/student/dashboard",
    campaign: "student_bundle_enrollment",
    studentAppPromo: true,
  });

  return {
    subject,
    html,
    text: `Hi ${studentName}, the bundle "${bundleName}" is now in your account. Open it at https://testkart.in/student/dashboard`,
  };
};

export const liveTestEnrollment = (
  studentName: string,
  testName: string,
  scheduledDate: Date
): EmailTemplateResult => {
  const subject = `You're registered: ${testName}`;
  const formattedDate = formatIstDateTime(scheduledDate);
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: `Starts ${formattedDate}. Log in 10 minutes early.`,
    eyebrow: "Live test",
    tone: "mint",
    heading: "You're registered",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
      <p style="margin:0;">You're registered for <strong>${esc(testName)}</strong>. Log in 10 minutes early so you're ready when it starts.</p>
    `,
    table: [{ label: "Starts", value: formattedDate, emphasize: true }],
    ctaLabel: "View live tests",
    ctaUrl: "https://testkart.in/live-test",
    campaign: "student_live_test_enrollment",
    studentAppPromo: true,
  });

  return {
    subject,
    html,
    text: `Hi ${studentName}, you're registered for "${testName}", starting ${formattedDate}. Log in 10 minutes early.`,
  };
};

export const paymentSuccessful = (
  orderDetails: OrderDetails
): EmailTemplateResult => {
  const subject = `Payment received for order #${orderDetails.orderId}`;
  const html = getBrandedEmailHtml({
    title: subject,
    eyebrow: "Payment received",
    accent: "success",
    heading: "We've received your payment",
    bodyHtml: `<p style="margin:0;">Thanks for your payment for order #${orderDetails.orderId}.</p>`,
    table: [{ label: "Amount paid", value: rupees(orderDetails.totalAmount), emphasize: true }],
    campaign: "student_payment_successful",
    studentAppPromo: true,
  });

  return {
    subject,
    html,
    text: `We've received your payment of ${rupees(orderDetails.totalAmount)} for order #${orderDetails.orderId}.`,
  };
};

export const passwordReset = (resetLink: string): EmailTemplateResult => {
  const subject = "Reset your Testkart password";
  // No campaign: a one-time security link is not tagged for analytics.
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: "The link works for one hour.",
    eyebrow: "Password reset",
    tone: "blue",
    heading: "Reset your password",
    bodyHtml: `
      <p style="margin:0 0 12px;">We got a request to reset the password on your Testkart account. The link below works for one hour.</p>
      <p style="margin:0;">If you did not ask for it, you can ignore this email.</p>
    `,
    ctaLabel: "Reset my password",
    ctaUrl: resetLink,
  });

  return {
    subject,
    html,
    text: `Reset your password by visiting this link: ${resetLink}`,
  };
};

export const withdrawalRequested = (
  teacherName: string,
  amount: number
): EmailTemplateResult => {
  const subject = "We got your withdrawal request";
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_withdrawal_requested",
    preheaderText: "Payouts are processed within 2 to 3 business days.",
    eyebrow: "Withdrawal",
    tone: "mint",
    heading: "Your withdrawal is in the queue",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">We have your request to withdraw <strong>${rupees(amount)}</strong>. Our team processes payouts within 2 to 3 business days.</p>
    `,
    ctaLabel: "View my earnings",
    ctaUrl: "https://testkart.in/teacher/earnings",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, we received your withdrawal request for ${rupees(amount)}. It will be processed in 2-3 business days.`,
  };
};

const STUDENT_WITHDRAWAL_COPY: Record<
  "completed" | "failed" | "cancelled" | "pending",
  { subject: string; eyebrow: string; accent: EmailAccent; heading: string; line: (amount: string) => string }
> = {
  completed: {
    subject: "Your withdrawal is complete",
    eyebrow: "Withdrawal complete",
    accent: "success",
    heading: "Your money is on its way",
    line: (amount) => `We've sent <strong>${amount}</strong> to your bank account. It should reach you shortly.`,
  },
  failed: {
    subject: "Your withdrawal could not be completed",
    eyebrow: "Withdrawal failed",
    accent: "danger",
    heading: "Your withdrawal could not be completed",
    line: (amount) => `We could not complete your withdrawal of <strong>${amount}</strong>. Check your wallet for details, or write to us and we'll help.`,
  },
  cancelled: {
    subject: "Your withdrawal was cancelled",
    eyebrow: "Withdrawal cancelled",
    accent: "warning",
    heading: "Your withdrawal was cancelled",
    line: (amount) => `Your withdrawal request for <strong>${amount}</strong> was cancelled. Check your wallet for details.`,
  },
  pending: {
    subject: "Your withdrawal is being processed",
    eyebrow: "Withdrawal",
    accent: "info",
    heading: "Your withdrawal is being processed",
    line: (amount) => `Your withdrawal request for <strong>${amount}</strong> is being processed.`,
  },
};

const TEACHER_WITHDRAWAL_COPY: Record<
  "completed" | "failed" | "cancelled" | "pending",
  { subject: string; eyebrow: string; tone: EmailTone; heading: string; line: (amount: string) => string }
> = {
  completed: {
    subject: "Your withdrawal is complete",
    eyebrow: "Withdrawal complete",
    tone: "sage",
    heading: "Your money is on its way",
    line: (amount) => `We have sent <strong>${amount}</strong> to your bank account. It should reach you shortly.`,
  },
  failed: {
    subject: "Your withdrawal could not be completed",
    eyebrow: "Withdrawal failed",
    tone: "peach",
    heading: "Your withdrawal could not be completed",
    line: (amount) =>
      `We could not complete your withdrawal of <strong>${amount}</strong>. Open your earnings page for details, or write to us and we will help.`,
  },
  cancelled: {
    subject: "Your withdrawal was cancelled",
    eyebrow: "Withdrawal cancelled",
    tone: "butter",
    heading: "Your withdrawal was cancelled",
    line: (amount) =>
      `Your withdrawal request for <strong>${amount}</strong> was cancelled. Open your earnings page for details.`,
  },
  pending: {
    subject: "Your withdrawal is being processed",
    eyebrow: "Withdrawal",
    tone: "blue",
    heading: "Your withdrawal is being processed",
    line: (amount) => `Your withdrawal request for <strong>${amount}</strong> is being processed.`,
  },
};

export const withdrawalProcessed = (
  teacherName: string,
  amount: number,
  status: "completed" | "failed" | "cancelled" | "pending",
  forStudent = false
): EmailTemplateResult => {
  if (forStudent) {
    const copy = STUDENT_WITHDRAWAL_COPY[status];
    return {
      subject: copy.subject,
      html: getBrandedEmailHtml({
        title: copy.subject,
        eyebrow: copy.eyebrow,
        accent: copy.accent,
        heading: copy.heading,
        bodyHtml: `
          <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
          <p style="margin:0;">${copy.line(rupees(amount))}</p>
        `,
        ctaLabel: "View my wallet",
        ctaUrl: "https://testkart.in/student/wallet",
        campaign: "student_withdrawal_processed",
        studentAppPromo: true,
      }),
      text: `Hi ${teacherName}, your withdrawal of ${rupees(amount)} is now ${status}. See your wallet: https://testkart.in/student/wallet`,
    };
  }

  const copy = TEACHER_WITHDRAWAL_COPY[status];
  const html = getBrandedEmailHtml({
    title: copy.subject,
    audience: "teacher",
    campaign: `teacher_withdrawal_${status}`,
    eyebrow: copy.eyebrow,
    tone: copy.tone,
    heading: copy.heading,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">${copy.line(rupees(amount))}</p>
    `,
    ctaLabel: "View my earnings",
    ctaUrl: "https://testkart.in/teacher/earnings",
  });

  return {
    subject: copy.subject,
    html,
    text: `Hi ${teacherName}, your withdrawal of ${rupees(amount)} is now ${status}. See https://testkart.in/teacher/earnings`,
  };
};

export const sponsoredEnrollment = (
  studentName: string,
  itemName: string,
  sponsorName: string
): EmailTemplateResult => {
  const subject = `You've been enrolled in ${itemName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    preheaderText: `${esc(sponsorName)} has enrolled you. It is ready in your dashboard.`,
    eyebrow: "Sponsored for you",
    tone: "mint",
    heading: "You've been enrolled",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
      <p style="margin:0;"><strong>${esc(sponsorName)}</strong> has enrolled you in <strong>${esc(itemName)}</strong>. It is ready in your dashboard.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/student/dashboard",
    campaign: "student_sponsored_enrollment",
    studentAppPromo: true,
  });

  return {
    subject,
    html,
    text: `Hi ${studentName}, ${sponsorName} has enrolled you in "${itemName}". Open it at https://testkart.in/student/dashboard`,
  };
};

export const newStudentEnrolled = (
  teacherName: string,
  studentName: string,
  itemName: string
): EmailTemplateResult => {
  const subject = `New enrolment: ${itemName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_new_student_enrolled",
    preheaderText: `${studentName} enrolled in ${itemName}.`,
    eyebrow: "New enrolment",
    tone: "mint",
    heading: "You have a new student",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;"><strong>${esc(studentName)}</strong> just enrolled in <strong>${esc(itemName)}</strong>.</p>
    `,
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/teacher/dashboard",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, ${studentName} has enrolled in "${itemName}".`,
  };
};

export const subscriptionActivated = (
  teacherName: string,
  planName: string,
  amount: number,
  startDate: Date,
  endDate: Date
): EmailTemplateResult => {
  const subject = `Your ${planName} subscription is active`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_subscription_activated",
    preheaderText: `Active until ${formatIstDate(endDate)}.`,
    eyebrow: "Subscription",
    tone: "sage",
    heading: "Your subscription is active",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">Your <strong>${esc(planName)}</strong> plan is active. Everything it includes is open in your console.</p>
    `,
    table: [
      { label: "Amount paid", value: rupees(amount), emphasize: true },
      { label: "Starts", value: formatIstDate(startDate) },
      { label: "Ends", value: formatIstDate(endDate) },
    ],
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/teacher/dashboard",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, your subscription to ${planName} is active from ${formatIstDate(startDate)} to ${formatIstDate(endDate)}. Amount paid: ${rupees(amount)}.`,
  };
};

export const subscriptionUpgraded = (
  teacherName: string,
  oldPlanName: string,
  newPlanName: string,
  amount: number,
  startDate: Date,
  endDate: Date
): EmailTemplateResult => {
  const subject = `Your subscription is now ${newPlanName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_subscription_upgraded",
    preheaderText: `Upgraded from ${oldPlanName}.`,
    eyebrow: "Subscription",
    tone: "sage",
    heading: "Your subscription is upgraded",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">Your plan moved from <strong>${esc(oldPlanName)}</strong> to <strong>${esc(newPlanName)}</strong>.</p>
    `,
    table: [
      { label: "Amount paid", value: rupees(amount), emphasize: true },
      { label: "Starts", value: formatIstDate(startDate) },
      { label: "Ends", value: formatIstDate(endDate) },
    ],
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/teacher/dashboard",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, your subscription was upgraded to ${newPlanName}. Amount paid: ${rupees(amount)}. Valid from ${formatIstDate(startDate)} to ${formatIstDate(endDate)}.`,
  };
};

export const subscriptionRenewed = (
  teacherName: string,
  planName: string,
  amount: number,
  newEndDate: Date
): EmailTemplateResult => {
  const subject = `Your ${planName} subscription has renewed`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_subscription_renewed",
    preheaderText: `Now active until ${formatIstDate(newEndDate)}.`,
    eyebrow: "Subscription",
    tone: "sage",
    heading: "Your subscription has renewed",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">Your <strong>${esc(planName)}</strong> plan renewed automatically. Nothing changes for you.</p>
    `,
    table: [
      { label: "Amount charged", value: rupees(amount), emphasize: true },
      { label: "Active until", value: formatIstDate(newEndDate) },
    ],
    ctaLabel: "Open my dashboard",
    ctaUrl: "https://testkart.in/teacher/dashboard",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, your subscription to ${planName} has been renewed. Amount charged: ${rupees(amount)}. Active until ${formatIstDate(newEndDate)}.`,
  };
};

export const subscriptionCancelled = (
  teacherName: string,
  planName: string,
  endDate: Date
): EmailTemplateResult => {
  const subject = `Your ${planName} subscription is cancelled`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_subscription_cancelled",
    preheaderText: `You keep your benefits until ${formatIstDate(endDate)}.`,
    eyebrow: "Subscription",
    tone: "butter",
    heading: "Your subscription is cancelled",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">We have cancelled your <strong>${esc(planName)}</strong> plan. You keep every benefit until <strong>${formatIstDate(endDate)}</strong>, you will not be charged again, and after that date your account moves to the Free plan.</p>
    `,
    ctaLabel: "Subscribe again",
    ctaUrl: "https://testkart.in/teacher/subscription",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, your subscription to ${planName} was cancelled. You have access until ${formatIstDate(endDate)}.`,
  };
};

export const subscriptionPaymentFailed = (
  teacherName: string,
  planName: string,
  amount: number
): EmailTemplateResult => {
  const subject = `Payment failed for your ${planName} subscription`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_subscription_payment_failed",
    preheaderText: "Retry it so your plan does not lapse.",
    eyebrow: "Subscription",
    tone: "peach",
    heading: "Your subscription payment failed",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">We could not collect <strong>${rupees(amount)}</strong> for your <strong>${esc(planName)}</strong> plan. Retry the payment or update your method so your plan does not lapse.</p>
    `,
    ctaLabel: "Retry the payment",
    ctaUrl: "https://testkart.in/teacher/subscription",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, your payment of ${rupees(amount)} for ${planName} failed. Retry it at https://testkart.in/teacher/subscription`,
  };
};

export const mandateCancelled = (
  teacherName: string,
  planName: string
): EmailTemplateResult => {
  const subject = `Auto-renewal is off for ${planName}`;
  const html = getBrandedEmailHtml({
    title: subject,
    audience: "teacher",
    campaign: "teacher_mandate_cancelled",
    preheaderText: "You will need to renew manually.",
    eyebrow: "Subscription",
    tone: "butter",
    heading: "Auto-renewal is off",
    bodyHtml: `
      <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
      <p style="margin:0;">Auto-renewal is off for your <strong>${esc(planName)}</strong> plan. It will not renew on its own, so renew it manually to keep your benefits after the current period ends.</p>
    `,
    ctaLabel: "View my subscription",
    ctaUrl: "https://testkart.in/teacher/subscription",
  });

  return {
    subject,
    html,
    text: `Hi ${teacherName}, auto-renewal for your ${planName} subscription has been turned off. You will need to renew manually when it expires.`,
  };
};
