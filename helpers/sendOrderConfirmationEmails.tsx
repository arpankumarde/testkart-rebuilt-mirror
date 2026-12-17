import { db } from "./db";
import { sendEmail } from "./sendEmail";
import { orderConfirmation, testEnrollment, courseEnrollment } from "./emailTemplates";
import { emailTemplatesExtra } from "./emailTemplatesExtra";
import { sql } from "kysely";
import { sendTemplateEmail } from "./sendTemplateEmail";
import {
  escapeEmailHtml,
  formatEmailDateTime,
  getBrandedEmailHtml,
  EmailTableRow,
} from "./emailBaseTemplate";
import { loadStoreEmailBrand } from "./storeEmail";
import { storeSender } from "./storeEmailBrand";
import { transactionEmailItems } from "./transactionEmailItems";

/**
 * Sends order confirmation and enrollment emails for a completed order.
 * This is fire-and-forget and should not block the main flow.
 *
 * For an order placed on a TeachApp store, the student's emails come from that
 * store. Every other recipient still hears from Testkart.
 *
 * A buyer with no email on file only loses the emails addressed to them. The
 * internal transactions notification, the teacher purchase alerts and the promo
 * code alert are not addressed to the student and always go out - mobile-OTP
 * signups routinely reach checkout before an email exists on their account, and
 * orders.emails_sent_at is claimed once, so nothing retries them later.
 */
export async function sendOrderConfirmationEmails(orderId: number, userId: number): Promise<void> {
  // Fetch user details
  const user = await db
    .selectFrom("students")
    .select(["email", "displayName"])
    .where("id", "=", userId)
    .executeTakeFirst();

  const studentEmail = user?.email ?? null;
  const studentName = user?.displayName ?? `User #${userId}`;

  if (!studentEmail) {
    console.log(`[sendOrderConfirmationEmails] User ${userId} has no email on file for order ${orderId}, sending internal and teacher notifications only`);
  }

  // Fetch order details
  const order = await db
    .selectFrom("orders")
    .leftJoin("stores", "stores.id", "orders.storeId")
    .leftJoin("courseBundles", "courseBundles.id", "orders.bundleId")
    .select(["orders.totalAmount", "orders.createdAt", "orders.storeId", "stores.handle as storeHandle", "orders.bundleId", "courseBundles.title as bundleTitle", "courseBundles.teacherId as bundleTeacherId"])
    .where("orders.id", "=", orderId)
    .executeTakeFirst();

  if (!order) {
    console.error(`[sendOrderConfirmationEmails] Order ${orderId} not found`);
    return;
  }

  const store = await loadStoreEmailBrand(order.storeId);

  // Fetch order items with details
  const orderItems = await db
    .selectFrom("orderItems")
    .leftJoin("mockTests", "orderItems.mockTestId", "mockTests.id")
    .leftJoin("courses", "orderItems.courseId", "courses.id")
    .leftJoin("digitalProducts", "orderItems.digitalProductId", "digitalProducts.id")
    .leftJoin("liveCourses", "orderItems.liveCourseId", "liveCourses.id")
    .leftJoin("mentorshipBookings", "orderItems.mentorshipBookingId", "mentorshipBookings.id")
    .leftJoin("groupLessons", "orderItems.groupLessonId", "groupLessons.id")
    .select([
      "orderItems.liveCourseId",
      "liveCourses.title as liveCourseTitle",
      "liveCourses.teacherId as liveCourseTeacherId",
      "orderItems.mentorshipTeacherId",
      "mentorshipBookings.teacherId as bookingTeacherId",
      "groupLessons.teacherId as groupLessonTeacherId",
      "orderItems.mockTestId",
      "orderItems.courseId",
      "orderItems.digitalProductId",
      "orderItems.priceAtPurchase",
      "mockTests.title as testTitle",
      "mockTests.teacherId as testTeacherId",
      "courses.title as courseTitle",
      "courses.teacherId as courseTeacherId",
      "digitalProducts.title as productTitle",
      "digitalProducts.teacherId as digitalProductTeacherId",
    ])
    .where("orderItems.orderId", "=", orderId)
    .execute();

  // Build order details for confirmation email
  const items = orderItems.map((item) => {
    if (item.mockTestId) {
      return {
        title: item.testTitle || "Test Series",
        price: Number(item.priceAtPurchase),
        type: "test" as const,
      };
    } else if (item.courseId) {
      return {
        title: item.courseTitle || "Course",
        price: Number(item.priceAtPurchase),
        type: "course" as const,
      };
    } else if (item.digitalProductId) {
      return {
        title: item.productTitle || "Digital Product",
        price: Number(item.priceAtPurchase),
        type: "digital_product" as const,
      };
    } else if (item.liveCourseId) {
      return {
        title: `${item.liveCourseTitle || "Live course"} (live course)`,
        price: Number(item.priceAtPurchase),
        type: "course" as const,
      };
    }
    return {
      title: "Unknown Item",
      price: Number(item.priceAtPurchase),
      type: "digital_product" as const,
    };
  });

  const orderDetails = {
    orderId: orderId,
    totalAmount: Number(order.totalAmount),
    items: items,
    date: order.createdAt ?? new Date(),
  };

  // Send order confirmation email
  if (studentEmail) {
    const confirmationEmail = orderConfirmation(orderDetails, store);
    try {
      const result = await sendEmail({
        to: studentEmail,
        subject: confirmationEmail.subject,
        html: confirmationEmail.html,
        text: confirmationEmail.text,
        ...storeSender(store),
      });
      if (result.success) {
        console.log(`[sendOrderConfirmationEmails] Order confirmation sent for order ${orderId}`);
      } else {
        console.error(`[sendOrderConfirmationEmails] Failed to send order confirmation for order ${orderId}:`, result.error);
      }
    } catch (err) {
      console.error(`[sendOrderConfirmationEmails] Exception sending order confirmation for order ${orderId}:`, err);
    }
  }

  // Send individual enrollment emails for tests and courses
  for (const item of orderItems) {
    if (item.mockTestId && item.testTitle && item.testTeacherId) {
      // Fetch teacher details for test
      const teacher = await db
        .selectFrom("teachers")
        .select(["displayName", "email"])
        .where("id", "=", item.testTeacherId)
        .executeTakeFirst();

      if (teacher) {
        // Student enrollment email
        if (studentEmail) {
          const enrollmentEmail = testEnrollment(studentName, item.testTitle, teacher.displayName, store);
          try {
            const result = await sendEmail({
              to: studentEmail,
              subject: enrollmentEmail.subject,
              html: enrollmentEmail.html,
              text: enrollmentEmail.text,
              ...storeSender(store),
            });
            if (result.success) {
              console.log(`[sendOrderConfirmationEmails] Test enrollment email sent for ${item.testTitle}`);
            } else {
              console.error(`[sendOrderConfirmationEmails] Failed to send test enrollment email:`, result.error);
            }
          } catch (err) {
            console.error(`[sendOrderConfirmationEmails] Exception sending test enrollment email:`, err);
          }
        }

        // Teacher purchase notification email
        if (teacher.email) {
          const teacherNotifEmail = emailTemplatesExtra.newPurchaseNotification(
            teacher.displayName,
            studentName,
            item.testTitle,
            "test",
            Number(item.priceAtPurchase)
          );
          try {
            const result = await sendEmail({
              to: teacher.email,
              subject: teacherNotifEmail.subject,
              html: teacherNotifEmail.html,
              text: teacherNotifEmail.text,
            });
            if (result.success) {
              console.log(`[sendOrderConfirmationEmails] Teacher purchase notification sent for test ${item.testTitle}`);
            } else {
              console.error(`[sendOrderConfirmationEmails] Failed to send teacher purchase notification:`, result.error);
            }
          } catch (err) {
            console.error(`[sendOrderConfirmationEmails] Exception sending teacher purchase notification:`, err);
          }
        }
      }
    } else if (item.courseId && item.courseTitle && item.courseTeacherId) {
      // Fetch teacher details for course
      const teacher = await db
        .selectFrom("teachers")
        .select(["displayName", "email"])
        .where("id", "=", item.courseTeacherId)
        .executeTakeFirst();

      if (teacher) {
        // Student enrollment email
        if (studentEmail) {
          const enrollmentEmail = courseEnrollment(studentName, item.courseTitle, teacher.displayName, store);
          try {
            const result = await sendEmail({
              to: studentEmail,
              subject: enrollmentEmail.subject,
              html: enrollmentEmail.html,
              text: enrollmentEmail.text,
              ...storeSender(store),
            });
            if (result.success) {
              console.log(`[sendOrderConfirmationEmails] Course enrollment email sent for ${item.courseTitle}`);
            } else {
              console.error(`[sendOrderConfirmationEmails] Failed to send course enrollment email:`, result.error);
            }
          } catch (err) {
            console.error(`[sendOrderConfirmationEmails] Exception sending course enrollment email:`, err);
          }
        }

        // Teacher purchase notification email
        if (teacher.email) {
          const teacherNotifEmail = emailTemplatesExtra.newPurchaseNotification(
            teacher.displayName,
            studentName,
            item.courseTitle,
            "course",
            Number(item.priceAtPurchase)
          );
          try {
            const result = await sendEmail({
              to: teacher.email,
              subject: teacherNotifEmail.subject,
              html: teacherNotifEmail.html,
              text: teacherNotifEmail.text,
            });
            if (result.success) {
              console.log(`[sendOrderConfirmationEmails] Teacher purchase notification sent for course ${item.courseTitle}`);
            } else {
              console.error(`[sendOrderConfirmationEmails] Failed to send teacher purchase notification:`, result.error);
            }
          } catch (err) {
            console.error(`[sendOrderConfirmationEmails] Exception sending teacher purchase notification:`, err);
          }
        }
      }
    } else if (item.digitalProductId && item.productTitle && item.digitalProductTeacherId) {
      // Fetch teacher details for digital product
      const teacher = await db
        .selectFrom("teachers")
        .select(["displayName", "email"])
        .where("id", "=", item.digitalProductTeacherId)
        .executeTakeFirst();

      // Student digital product purchase email
      if (studentEmail) {
        const digitalProductEmail = emailTemplatesExtra.digitalProductPurchase(
          studentName,
          item.productTitle,
          teacher?.displayName ?? "Testkart",
          store
        );
        try {
          const result = await sendEmail({
            to: studentEmail,
            subject: digitalProductEmail.subject,
            html: digitalProductEmail.html,
            text: digitalProductEmail.text,
            ...storeSender(store),
          });
          if (result.success) {
            console.log(`[sendOrderConfirmationEmails] Digital product purchase email sent for ${item.productTitle}`);
          } else {
            console.error(`[sendOrderConfirmationEmails] Failed to send digital product purchase email:`, result.error);
          }
        } catch (err) {
          console.error(`[sendOrderConfirmationEmails] Exception sending digital product purchase email:`, err);
        }
      }

      // Teacher purchase notification email
      if (teacher?.email) {
        const teacherNotifEmail = emailTemplatesExtra.newPurchaseNotification(
          teacher.displayName,
          studentName,
          item.productTitle,
          "digital product",
          Number(item.priceAtPurchase)
        );
        try {
          const result = await sendEmail({
            to: teacher.email,
            subject: teacherNotifEmail.subject,
            html: teacherNotifEmail.html,
            text: teacherNotifEmail.text,
          });
          if (result.success) {
            console.log(`[sendOrderConfirmationEmails] Teacher purchase notification sent for digital product ${item.productTitle}`);
          } else {
            console.error(`[sendOrderConfirmationEmails] Failed to send teacher purchase notification:`, result.error);
          }
        } catch (err) {
          console.error(`[sendOrderConfirmationEmails] Exception sending teacher purchase notification:`, err);
        }
      }
    }
  }

  // Tell each teacher whose coupon the order used; an order can carry teacher offers plus one Testkart coupon.
  let usedPromoCodeString: string | null = null;
  try {
    const usages = await db.selectFrom("promoCodeUsages")
      .innerJoin("promoCodes", "promoCodes.id", "promoCodeUsages.promoCodeId")
      .leftJoin("teachers as teacher", "promoCodes.createdByTeacherId", "teacher.id")
      .select([
        "promoCodes.code",
        "promoCodeUsages.discountAmount",
        "teacher.id as teacherId",
        "teacher.email as teacherEmail",
        "teacher.displayName as teacherName",
      ])
      .where("promoCodeUsages.orderId", "=", orderId)
      .orderBy("promoCodeUsages.id", "asc")
      .execute();

    if (usages.length > 0) {
      usedPromoCodeString = usages.map((u) => u.code).join(" + ");
    }

    for (const usage of usages) {
      if (usage.teacherId === null || !usage.teacherEmail) continue;
      await sendTemplateEmail("promo_code_used", usage.teacherEmail, {
        teacherName: usage.teacherName ?? "Teacher",
        studentName: studentName,
        promoCode: usage.code,
        discountAmount: String(Number(usage.discountAmount)),
      }).catch(err => console.error("[sendOrderConfirmationEmails] Failed to send promo code used notification:", err));
    }
  } catch (err) {
    console.error("[sendOrderConfirmationEmails] Failed to process promo code notification:", err);
  }

  // Send transaction email to transactions@testkart.in for every order
  try {
    // Batch the seller lookup for the internal email only. Each item keeps its
    // own seller so mixed-teacher orders are not attributed to just one person.
    const itemSellerIds = orderItems.map(item => item.mockTestId ? item.testTeacherId :
      item.courseId ? item.courseTeacherId :
      item.digitalProductId ? item.digitalProductTeacherId :
      item.liveCourseId ? item.liveCourseTeacherId :
      item.mentorshipTeacherId ?? item.bookingTeacherId ?? item.groupLessonTeacherId);
    const transactionItems = transactionEmailItems(order, items.map((item, index) => ({ ...item, teacherId:itemSellerIds[index] })));
    const sellerIds = transactionItems.map(item => item.teacherId);
    const uniqueSellerIds = [...new Set(sellerIds.filter((id): id is number => id != null))];
    const sellerNames = new Map<number, string>();
    if (uniqueSellerIds.length > 0) {
      try {
        const teachers = await db.selectFrom("teachers").select(["id", "displayName", "academyName"])
          .where("id", "in", uniqueSellerIds).execute();
        for (const teacher of teachers) {
          const name = teacher.displayName?.trim() || teacher.academyName?.trim();
          if (name) sellerNames.set(teacher.id, name);
        }
      } catch (err) {
        console.error("[sendOrderConfirmationEmails] Failed to look up transaction seller names:", err);
      }
    }
    const sellerLabel = uniqueSellerIds.map(id => sellerNames.get(id) ?? "Teacher #" + id).join(", ") || "Not recorded";
    const itemRows: EmailTableRow[] = transactionItems.map((item, index) => ({
      label: `${escapeEmailHtml(item.title)} (${escapeEmailHtml(item.type.replace('_', ' '))})${uniqueSellerIds.length > 1 && sellerIds[index] != null ? " — " + escapeEmailHtml(sellerNames.get(sellerIds[index]!) ?? "Teacher #" + sellerIds[index]) : ""}`,
      value: `₹${item.price}`,
    }));
    itemRows.push({ label: "Total Amount", value: `₹${Number(order.totalAmount)}`, emphasize: true });

    const transactionsHtml = getBrandedEmailHtml({
      title: "New order completed",
      audience: "admin",
      eyebrow: "New order",
      tone: "mint",
      heading: "New order completed",
      subheading: `Order #${orderId}`,
      bodyHtml: `
        <p style="margin:0 0 8px;"><strong>Student:</strong> ${escapeEmailHtml(studentName)} (${studentEmail ? escapeEmailHtml(studentEmail) : "no email on file"})</p>
        <p style="margin:0 0 8px;"><strong>${uniqueSellerIds.length > 1 ? "Teachers:" : "Teacher:"}</strong> ${escapeEmailHtml(sellerLabel)}</p>
        <p style="margin:0 0 8px;"><strong>Order date:</strong> ${order.createdAt ? formatEmailDateTime(new Date(order.createdAt)) : "not recorded"}</p>
        <p style="margin:0 0 8px;"><strong>Sold on:</strong> ${order.storeHandle ? `TeachApp (${escapeEmailHtml(order.storeHandle)})` : "Testkart"}</p>
        <p style="margin:0;"><strong>Promo code used:</strong> ${usedPromoCodeString ? escapeEmailHtml(usedPromoCodeString) : "None"}</p>
      `,
      table: itemRows,
    });

        await sendEmail({
      to: "transactions@testkart.in",
      subject: `New Order Completed - #${orderId}`,
      html: transactionsHtml,
    }).catch(err => console.error("[sendOrderConfirmationEmails] Failed to send transactions notification email:", err));
  } catch (err) {
    console.error("[sendOrderConfirmationEmails] Failed to generate transactions notification email:", err);
  }
}