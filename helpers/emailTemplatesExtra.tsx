import {
  escapeEmailHtml as esc,
  formatEmailDateTime as formatDate,
  formatEmailRupees as rupees,
  getBrandedEmailHtml,
} from "./emailBaseTemplate";
import { withStoreLinks, type StoreEmailBrand } from "./storeEmailBrand";

export type EmailTemplateResult = {
  subject: string;
  html: string;
  text: string;
};

export const emailTemplatesExtra = {
  paymentFailed: (
    studentName: string,
    orderId: number | string,
    amount: number,
    forStudent = true
  ): EmailTemplateResult => {
    const subject = `Payment failed for order #${orderId}`;
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: "Your payment did not go through. You can try again from your cart.",
      eyebrow: "Payment failed",
      accent: "danger",
      heading: "Your payment didn't go through",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;">The payment of <strong>${rupees(amount)}</strong> for order #${orderId} did not go through. You can try again from your cart.</p>
      `,
      ctaLabel: "Try again",
      ctaUrl: "https://testkart.in/cart",
      campaign: forStudent ? "student_payment_failed" : undefined,
      studentAppPromo: forStudent,
    });

    return {
      subject,
      html,
      text: `Hi ${studentName}, the payment of ${rupees(amount)} for order #${orderId} did not go through. Try again at https://testkart.in/cart`,
    };
  },

  testCompleted: (
    studentName: string,
    testName: string,
    score: number,
    totalMarks: number,
    maxPossibleMarks: number,
    correctAnswers: number,
    totalQuestions: number,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Your result: ${testName}`;
    const scoreLabel = Number.isFinite(score) ? `${Number(score.toFixed(2))}%` : "-";
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: `You scored ${scoreLabel}. See the full breakdown.`,
      eyebrow: "Result",
      accent: "success",
      heading: "Your result is in",
      subheading: esc(testName),
      bodyHtml: `<p style="margin:0;">Hi ${esc(studentName)}, here is how you did.</p>`,
      table: [
        { label: "Score", value: scoreLabel, emphasize: true },
        { label: "Marks", value: `${totalMarks} / ${maxPossibleMarks}` },
        { label: "Correct answers", value: `${correctAnswers} / ${totalQuestions}` },
      ],
      ctaLabel: "See full results",
      ctaUrl: "https://testkart.in/student/tests",
      campaign: "student_test_completed",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, you scored ${scoreLabel} in "${testName}" (${totalMarks}/${maxPossibleMarks} marks, ${correctAnswers}/${totalQuestions} correct). See full results at https://testkart.in/student/tests`, store),
    };
  },

  freeTestEnrollment: (
    studentName: string,
    testName: string,
    teacherName: string,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `You're enrolled: ${testName}`;
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: "Your free test is in your account. You can start right away.",
      eyebrow: "Free test",
      tone: "blue",
      heading: "Your free test is ready",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;"><strong>${esc(testName)}</strong> by ${esc(teacherName)} is now in your account. You can start right away.</p>
      `,
      ctaLabel: "Start the test",
      ctaUrl: "https://testkart.in/student/tests",
      campaign: "student_free_test_enrollment",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, "${testName}" by ${teacherName} is now in your account. Start at https://testkart.in/student/tests`, store),
    };
  },

  freeCourseEnrollment: (
    studentName: string,
    courseName: string,
    teacherName: string,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `You're enrolled: ${courseName}`;
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: "Your free course is in your account. Start with the first lesson.",
      eyebrow: "Free course",
      tone: "lavender",
      heading: "Your free course is ready",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;"><strong>${esc(courseName)}</strong> by ${esc(teacherName)} is now in your account. Start with the first lesson whenever you're ready.</p>
      `,
      ctaLabel: "Start learning",
      ctaUrl: "https://testkart.in/student/courses",
      campaign: "student_free_course_enrollment",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, "${courseName}" by ${teacherName} is now in your account. Start learning at https://testkart.in/student/courses`, store),
    };
  },

  liveTestEnrolled: (
    studentName: string,
    testName: string,
    scheduledDate: Date,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `You're registered: ${testName}`;
    const formattedDate = formatDate(scheduledDate);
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
      campaign: "student_live_test_enrolled",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, you're registered for "${testName}", starting ${formattedDate}. Log in 10 minutes early. https://testkart.in/live-test`, store),
    };
  },

  newReviewReceived: (
    teacherName: string,
    studentName: string,
    itemName: string,
    itemType: "test" | "product" | "course",
    rating: number,
    reviewText?: string
  ): EmailTemplateResult => {
    const subject = `New review on ${itemName}`;
    const html = getBrandedEmailHtml({
      title: subject,
      audience: "teacher",
      campaign: "teacher_new_review",
      preheaderText: `${rating} out of 5 from ${studentName}.`,
      eyebrow: "New review",
      tone: "butter",
      heading: "You have a new review",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
        <p style="margin:0;"><strong>${esc(studentName)}</strong> rated your ${itemType} <strong>${esc(itemName)}</strong> ${rating} out of 5.</p>
        ${
          reviewText
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF6F0" style="margin:16px 0 0;background-color:#FAF6F0;border:1px solid #E4DFD7;border-radius:12px;border-collapse:separate;"><tr><td style="padding:14px 16px;font-size:15px;line-height:1.6;color:#3D4351;">${esc(reviewText)}</td></tr></table>`
            : ""
        }
      `,
      ctaLabel: "View my reviews",
      ctaUrl: "https://testkart.in/teacher/reviews",
    });

    return {
      subject,
      html,
      text: `Hi ${teacherName}, ${studentName} rated "${itemName}" ${rating} out of 5.${
        reviewText ? ` They said: "${reviewText}"` : ""
      } View your reviews at https://testkart.in/teacher/reviews`,
    };
  },

  mentorshipBookingConfirmed: (
    studentName: string,
    teacherName: string,
    sessionTitle: string,
    scheduledAt: Date,
    durationMinutes: number,
    bookingId: string,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Booked: 1:1 session with ${teacherName}`;
    const formattedDate = formatDate(scheduledAt);
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: `${formattedDate}. Join from your dashboard a few minutes early.`,
      eyebrow: "Session booked",
      tone: "lavender",
      heading: "Your session is booked",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;">Join from your dashboard a few minutes before the start time. The room opens automatically.</p>
      `,
      table: [
        { label: "Session", value: esc(sessionTitle) },
        { label: "Teacher", value: esc(teacherName) },
        { label: "Starts", value: formattedDate, emphasize: true },
        { label: "Duration", value: `${durationMinutes} minutes` },
      ],
      ctaLabel: "View my booking",
      ctaUrl: `https://testkart.in/student/mentorship/bookings/${bookingId}`,
      campaign: "student_mentorship_booking_confirmed",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, your ${durationMinutes}-minute session "${sessionTitle}" with ${teacherName} is booked for ${formattedDate}. View it at https://testkart.in/student/mentorship/bookings/${bookingId}`, store),
    };
  },

  mentorshipBookingCancelled: (
    recipientName: string,
    otherPartyName: string,
    sessionTitle: string,
    scheduledAt: Date,
    reason: string,
    forStudent: boolean,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Cancelled: ${sessionTitle}`;
    const formattedDate = formatDate(scheduledAt);
    const html = getBrandedEmailHtml({
      title: subject,
      audience: forStudent ? "student" : "teacher",
      campaign: forStudent ? "student_session_cancelled" : "teacher_session_cancelled",
      eyebrow: "Session cancelled",
      accent: "danger",
      heading: "Session cancelled",
      subheading: `Hi ${esc(recipientName)}`,
      bodyHtml: `<p style="margin:0 0 8px;">Your session <strong>"${esc(sessionTitle)}"</strong> with ${esc(otherPartyName)}, scheduled for <strong>${formattedDate}</strong>, has been cancelled.</p><p style="margin:0;">Reason: ${esc(reason)}</p>`,
      ctaLabel: forStudent ? "Find another session" : "Open my dashboard",
      ctaUrl: forStudent ? "https://testkart.in/mentorship" : "https://testkart.in/teacher/dashboard",
      store: forStudent ? store : null,
    });

    return {
      subject,
      html,
      text: `Hi ${recipientName}, your session "${sessionTitle}" with ${otherPartyName} on ${formattedDate} has been cancelled. Reason: ${reason}`,
    };
  },

  mentorshipBookingRescheduled: (
    recipientName: string,
    otherPartyName: string,
    sessionTitle: string,
    newScheduledAt: Date,
    forStudent: boolean,
    bookingId: string,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Rescheduled: ${sessionTitle}`;
    const formattedDate = formatDate(newScheduledAt);
    const html = getBrandedEmailHtml({
      title: subject,
      audience: forStudent ? "student" : "teacher",
      campaign: forStudent ? "student_session_rescheduled" : "teacher_session_rescheduled",
      eyebrow: "New time",
      accent: "info",
      heading: "Session rescheduled",
      subheading: `Hi ${esc(recipientName)}`,
      bodyHtml: `<p style="margin:0;">Your session <strong>"${esc(sessionTitle)}"</strong> with ${esc(otherPartyName)} has a new time: <strong>${formattedDate}</strong>.</p>`,
      ctaLabel: forStudent ? "View my booking" : "View the booking",
      ctaUrl: forStudent
        ? `https://testkart.in/student/mentorship/bookings/${bookingId}`
        : "https://testkart.in/teacher/mentorship/bookings",
      store: forStudent ? store : null,
    });

    return {
      subject,
      html,
      text: `Hi ${recipientName}, your session "${sessionTitle}" with ${otherPartyName} was rescheduled to ${formattedDate}.`,
    };
  },

  groupLessonCancelled: (
    studentName: string,
    teacherName: string,
    lessonTitle: string,
    scheduledAt: Date,
    reason: string
  ): EmailTemplateResult => {
    const subject = `Cancelled: ${lessonTitle}`;
    const formattedDate = formatDate(scheduledAt);
    const html = getBrandedEmailHtml({
      title: subject,
      eyebrow: "Lesson cancelled",
      accent: "danger",
      heading: "Your group lesson was cancelled",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;"><strong>${esc(lessonTitle)}</strong> with ${esc(teacherName)}, planned for <strong>${formattedDate}</strong>, has been cancelled.</p>
      `,
      table: [{ label: "Reason", value: esc(reason) }],
      ctaLabel: "Find another lesson",
      ctaUrl: "https://testkart.in/mentorship/group-lessons",
      campaign: "student_group_lesson_cancelled",
      studentAppPromo: true,
    });

    return {
      subject,
      html,
      text: `Hi ${studentName}, the group lesson "${lessonTitle}" with ${teacherName} on ${formattedDate} has been cancelled. Reason: ${reason}`,
    };
  },

  groupLessonEnrolled: (
    studentName: string,
    teacherName: string,
    lessonTitle: string,
    scheduledAt: Date,
    groupLessonId: string
  ): EmailTemplateResult => {
    const subject = `You're enrolled: ${lessonTitle}`;
    const formattedDate = formatDate(scheduledAt);
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: `Your seat is confirmed for ${formattedDate}.`,
      eyebrow: "Group lesson",
      accent: "success",
      heading: "You're enrolled",
      bodyHtml: `<p style="margin:0;">Hi ${esc(studentName)}, your seat is confirmed.</p>`,
      table: [
        { label: "Lesson", value: esc(lessonTitle) },
        { label: "Teacher", value: esc(teacherName) },
        { label: "Starts", value: formattedDate, emphasize: true },
      ],
      ctaLabel: "View my lesson",
      ctaUrl: `https://testkart.in/student/mentorship/group-lessons/${groupLessonId}`,
      campaign: "student_group_lesson_enrolled",
      studentAppPromo: true,
    });

    return {
      subject,
      html,
      text: `Hi ${studentName}, you're enrolled in "${lessonTitle}" with ${teacherName} on ${formattedDate}. https://testkart.in/student/mentorship/group-lessons/${groupLessonId}`,
    };
  },

  groupLessonRemoved: (
    studentName: string,
    teacherName: string,
    lessonTitle: string,
    reason: string
  ): EmailTemplateResult => {
    const subject = `Removed from: ${lessonTitle}`;
    const html = getBrandedEmailHtml({
      title: subject,
      eyebrow: "Group lesson",
      accent: "warning",
      heading: "You were removed from a lesson",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;">${esc(teacherName)} removed you from the group lesson <strong>${esc(lessonTitle)}</strong>.</p>
      `,
      table: [{ label: "Reason", value: esc(reason) }],
      ctaLabel: "Find another lesson",
      ctaUrl: "https://testkart.in/mentorship/group-lessons",
      campaign: "student_group_lesson_removed",
      studentAppPromo: true,
    });

    return {
      subject,
      html,
      text: `Hi ${studentName}, ${teacherName} removed you from "${lessonTitle}". Reason: ${reason}`,
    };
  },

  newPurchaseNotification: (
    teacherName: string,
    studentName: string,
    itemName: string,
    itemType: string,
    amount: number
  ): EmailTemplateResult => {
    const subject = `New sale: ${itemName}`;
    const html = getBrandedEmailHtml({
      title: subject,
      audience: "teacher",
      campaign: "teacher_new_purchase",
      preheaderText: `${studentName} bought ${itemName}.`,
      eyebrow: "New sale",
      tone: "mint",
      heading: "You made a sale",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(teacherName)},</p>
        <p style="margin:0;"><strong>${esc(studentName)}</strong> just bought your ${esc(itemType)} <strong>${esc(itemName)}</strong>.</p>
      `,
      table: [
        { label: "Item", value: esc(itemName) },
        { label: "Student", value: esc(studentName) },
        { label: "Amount", value: rupees(amount), emphasize: true },
      ],
      ctaLabel: "Open my dashboard",
      ctaUrl: "https://testkart.in/teacher/dashboard",
    });

    return {
      subject,
      html,
      text: `Hi ${teacherName}, ${studentName} purchased "${itemName}" for ${rupees(amount)}. Dashboard: https://testkart.in/teacher/dashboard`,
    };
  },

  bundleEnrollmentStudent: (
    studentName: string,
    bundleName: string,
    teacherName: string,
    includedItems: string[],
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Your bundle is unlocked: ${bundleName}`;
    const itemsHtml = includedItems.map((item) => `<li style="margin:0 0 4px;">${esc(item)}</li>`).join("");
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: "Everything in your bundle is in your account.",
      eyebrow: "Bundle",
      tone: "sage",
      heading: "Your bundle is unlocked",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0 0 12px;"><strong>${esc(bundleName)}</strong> by ${esc(teacherName)} is now in your account. It includes:</p>
        <ul style="margin:0;padding:0 0 0 20px;">${itemsHtml}</ul>
      `,
      ctaLabel: "Open my dashboard",
      ctaUrl: "https://testkart.in/student/dashboard",
      campaign: "student_bundle_unlocked",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, the bundle "${bundleName}" by ${teacherName} is now in your account. It includes: ${includedItems.join(", ")}. Open it at https://testkart.in/student/dashboard`, store),
    };
  },

  digitalProductPurchase: (
    studentName: string,
    productName: string,
    teacherName: string,
    store?: StoreEmailBrand | null
  ): EmailTemplateResult => {
    const subject = `Your study notes are ready: ${productName}`;
    const html = getBrandedEmailHtml({
      title: subject,
      preheaderText: "Your study notes are in your account. Start reading right away.",
      eyebrow: "Study notes",
      tone: "butter",
      heading: "Your study notes are ready",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${esc(studentName)},</p>
        <p style="margin:0;"><strong>${esc(productName)}</strong> by ${esc(teacherName)} is now in your account. You can start reading right away.</p>
      `,
      ctaLabel: "Read now",
      ctaUrl: "https://testkart.in/student/shop",
      campaign: "student_digital_product_purchase",
      studentAppPromo: true,
      store,
    });

    return {
      subject,
      html,
      text: withStoreLinks(`Hi ${studentName}, "${productName}" by ${teacherName} is now in your account. Read it at https://testkart.in/student/shop`, store),
    };
  },
};
