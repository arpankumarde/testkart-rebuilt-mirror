import type { Kysely, Selectable } from "kysely";
import { db } from "./db";
import type { DB, LiveCourses, Users } from "./schema";
import { createCashfreeRefund, fetchCashfreeRefund, type CashfreeRefund } from "./cashfree";
import { LIVE_COURSE_REFUND_CLOSES_AT_CLASS, liveCourseSlugBase } from "./liveCourseRules";
import { recordGatewayRefund, type RefundSource } from "./paymentRefunds";
import { startPayuRefund } from "./payuRefunds";

/*
 * Server-only live course logic. A live course owns its classes as group_lessons rows
 * (live_course_id), so the classroom, Daily rooms, chat and the teacher's shared calendar work for
 * them unchanged. Teachers earn per held class up to the course's min classes (see
 * liveCourseEarnings in liveCourseRules and the live_course branch of teacherEarningsSql); classes
 * that can no longer reach the min are refunded to students by liveCourseShortfall.
 */

type Exec = Kysely<DB>;
export type LiveCourseRow = Selectable<LiveCourses>;

export class LiveCourseError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const errorResponse = (error: unknown, fallback = "Something went wrong.") => {
  const status = error instanceof LiveCourseError ? error.status : 400;
  const message = error instanceof Error ? error.message : fallback;
  return { status, message };
};

type SessionUser = Pick<Selectable<Users>, "id" | "role">;

/** Teachers need an approved live teaching application to create or publish a live course. */
export async function assertApprovedLiveTeacher(user: SessionUser, teacherId: number): Promise<void> {
  if (user.role === "admin") return;
  if (user.role !== "teacher") throw new LiveCourseError("Only teachers can manage live courses.", 403);
  const row = await db.selectFrom("teachers").select("liveTeachingStatus").where("id", "=", teacherId).executeTakeFirst();
  if (row?.liveTeachingStatus !== "approved") {
    throw new LiveCourseError("Live courses open once your live teaching application is approved.", 403);
  }
}

/** The course if this teacher (or a team member acting for them) or an admin may manage it. */
export async function getManagedCourse(
  courseId: string,
  user: SessionUser,
  effectiveTeacherId: number,
  exec: Exec = db
): Promise<LiveCourseRow> {
  if (user.role !== "teacher" && user.role !== "admin") throw new LiveCourseError("Unauthorized", 403);
  const course = await exec.selectFrom("liveCourses").selectAll().where("id", "=", courseId).executeTakeFirst();
  if (!course || (user.role !== "admin" && course.teacherId !== effectiveTeacherId)) {
    throw new LiveCourseError("Live course not found.", 404);
  }
  return course;
}

export async function uniqueLiveCourseSlug(title: string, excludeId?: string, exec: Exec = db): Promise<string> {
  const base = liveCourseSlugBase(title);
  let q = exec.selectFrom("liveCourses").select("slug").where("slug", "like", `${base}%`);
  if (excludeId) q = q.where("id", "!=", excludeId);
  const taken = new Set((await q.execute()).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Keeps starts_on / ends_on equal to the first class start and the last class end. */
export async function syncCourseDates(exec: Exec, courseId: string): Promise<void> {
  const classes = await exec
    .selectFrom("groupLessons")
    .select(["startTime", "durationMinutes"])
    .where("liveCourseId", "=", courseId)
    .where("status", "!=", "cancelled")
    .orderBy("startTime", "asc")
    .execute();
  const first = classes[0];
  const last = classes.reduce<Date | null>((acc, c) => {
    const end = new Date(new Date(c.startTime).getTime() + c.durationMinutes * 60000);
    return !acc || end > acc ? end : acc;
  }, null);
  await exec
    .updateTable("liveCourses")
    .set({ startsOn: first ? first.startTime : null, endsOn: last, updatedAt: new Date() })
    .where("id", "=", courseId)
    .execute();
}

/**
 * When the refund guarantee closes: the start of the 3rd class that is not cancelled. Null while
 * the course has fewer classes than that, which keeps the window open.
 */
export async function refundClosesAt(courseId: string, exec: Exec = db): Promise<Date | null> {
  const row = await exec
    .selectFrom("groupLessons")
    .select("startTime")
    .where("liveCourseId", "=", courseId)
    .where("status", "!=", "cancelled")
    .orderBy("startTime", "asc")
    .offset(LIVE_COURSE_REFUND_CLOSES_AT_CLASS - 1)
    .limit(1)
    .executeTakeFirst();
  return row ? new Date(row.startTime) : null;
}

export function isRefundable(enrolledAt: Date, closesAt: Date | null, now = new Date()): boolean {
  if (!closesAt) return true;
  return now < closesAt && new Date(enrolledAt) < closesAt;
}

export type RefundOutcome = { enrollmentId: string; amount: number; refundStatus: string };

/**
 * Starts a Cashfree refund under our own refund id and records it in payment_refunds. If the call
 * fails (a timeout, or a retry after the first call landed), the refund is looked up by the same id
 * and an existing one counts as started.
 */
export async function startCashfreeRefund(args: {
  orderId: number;
  cashfreeOrderId: string;
  refundId: string;
  amount: number;
  note: string;
  source: RefundSource;
  reason?: string | null;
  createdBy?: string | null;
}): Promise<CashfreeRefund> {
  let refund: CashfreeRefund;
  try {
    refund = await createCashfreeRefund(args);
  } catch (error) {
    const existing = await fetchCashfreeRefund(args.cashfreeOrderId, args.refundId).catch(() => null);
    if (!existing?.refund_id) throw error;
    refund = existing;
  }
  try {
    await recordGatewayRefund({
      orderId: args.orderId,
      refundId: args.refundId,
      amount: args.amount,
      source: args.source,
      reason: args.reason ?? args.note,
      createdBy: args.createdBy,
      refund,
    });
  } catch (error) {
    console.error(`[startCashfreeRefund] Refund ${args.refundId} started but could not be recorded:`, error);
  }
  return refund;
}

const gatewayName = (paymentMethod: string | null) => (paymentMethod === "payu" ? "PayU" : "Cashfree");

/**
 * Starts a refund of a live class order on the gateway that took it (Cashfree or PayU) and records
 * it in payment_refunds. Retrying with the same refund id never refunds twice.
 */
export async function startLiveRefund(args: {
  orderId: number;
  paymentMethod: string | null;
  paymentTransactionId: string | null;
  refundId: string;
  amount: number;
  note: string;
  source: RefundSource;
  reason?: string | null;
  createdBy?: string | null;
}): Promise<{ refundStatus: string }> {
  if (!args.paymentTransactionId) throw new Error("This order has no gateway reference, so it cannot be refunded here.");
  if (args.paymentMethod === "cashfree") {
    const refund = await startCashfreeRefund({
      orderId: args.orderId,
      cashfreeOrderId: args.paymentTransactionId,
      refundId: args.refundId,
      amount: args.amount,
      note: args.note,
      source: args.source,
      reason: args.reason,
      createdBy: args.createdBy,
    });
    return { refundStatus: refund.refund_status ?? "PENDING" };
  }
  if (args.paymentMethod === "payu") {
    return startPayuRefund({
      orderId: args.orderId,
      txnid: args.paymentTransactionId,
      refundId: args.refundId,
      amount: args.amount,
      source: args.source,
      reason: args.reason ?? args.note,
      createdBy: args.createdBy,
    });
  }
  throw new Error("This order was not paid through Cashfree or PayU, so it cannot be refunded here.");
}

/**
 * Refunds in full a paid live class order that cannot be fulfilled (paid after it was cancelled or
 * failed, a second payment for a live course the student already has, or a course that closed while
 * they paid) and marks the order refunded. Works for Cashfree and PayU orders. The refund id is
 * fixed per order, so retries never refund twice. Returns false when the refund could not be
 * started; the order is left as it was.
 */
export async function refundUnfulfilledLiveOrder(args: {
  orderId: number;
  reason: string;
  amount?: number;
}): Promise<boolean> {
  const order = await db
    .selectFrom("orders")
    .select(["id", "status", "paymentMethod", "paymentTransactionId", "totalAmount"])
    .where("id", "=", args.orderId)
    .executeTakeFirst();
  if (!order) return false;
  if (order.status === "refunded") return true;
  if ((order.paymentMethod !== "cashfree" && order.paymentMethod !== "payu") || !order.paymentTransactionId) {
    console.error(`[refundUnfulfilledLiveOrder] Order ${order.id} was not paid through Cashfree or PayU; refund it by hand. ${args.reason}`);
    return false;
  }

  const refundId = `dup-${order.id}`;
  let refund: { refundStatus: string };
  try {
    refund = await startLiveRefund({
      orderId: order.id,
      paymentMethod: order.paymentMethod,
      paymentTransactionId: order.paymentTransactionId,
      refundId,
      amount: args.amount ?? Number(order.totalAmount),
      note: "Automatic refund",
      source: "auto",
      reason: args.reason,
      createdBy: "system",
    });
  } catch (error) {
    console.error(`[refundUnfulfilledLiveOrder] Refund for order ${order.id} could not be started:`, error);
    return false;
  }

  await db
    .updateTable("orders")
    .set({
      status: "refunded",
      refundedAt: new Date(),
      refundReason: `${args.reason} ${gatewayName(order.paymentMethod)} refund ${refundId} (${refund.refundStatus}).`.slice(0, 500),
      updatedAt: new Date(),
    })
    .where("id", "=", order.id)
    .where("status", "!=", "refunded")
    .execute();
  console.log(`[refundUnfulfilledLiveOrder] Order ${order.id} refunded automatically (${refundId}): ${args.reason}`);
  return true;
}

/**
 * Refunds what is left of one enrolment (the price less any shortfall refunds already made) through
 * the gateway that took it (Cashfree or PayU) and frees the seat; the teacher's credits for that
 * student drop out with it. `force` skips the refund window (admins, and a course that can no longer
 * hold any class). The gateway call runs outside any transaction; the refund id is fixed per
 * enrolment, so a retry never refunds twice.
 */
export async function refundLiveCourseEnrollment(args: {
  enrollmentId: string;
  by: string;
  force?: boolean;
}): Promise<RefundOutcome> {
  const row = await db
    .selectFrom("liveCourseEnrollments")
    .innerJoin("orders", "orders.id", "liveCourseEnrollments.orderId")
    .select([
      "liveCourseEnrollments.id",
      "liveCourseEnrollments.liveCourseId",
      "liveCourseEnrollments.status",
      "liveCourseEnrollments.enrolledAt",
      "liveCourseEnrollments.amountPaid",
      "liveCourseEnrollments.shortfallRefundAmount",
      "liveCourseEnrollments.refundRequestedAt",
      "orders.id as orderId",
      "orders.paymentMethod",
      "orders.paymentTransactionId",
    ])
    .where("liveCourseEnrollments.id", "=", args.enrollmentId)
    .executeTakeFirst();
  if (!row) throw new LiveCourseError("Enrolment not found.", 404);
  if (row.status !== "enrolled") throw new LiveCourseError("This enrolment was already refunded or removed.");
  if ((row.paymentMethod !== "cashfree" && row.paymentMethod !== "payu") || !row.paymentTransactionId) {
    throw new LiveCourseError("This enrolment was not paid through Cashfree or PayU, so it cannot be refunded here.");
  }
  if (!args.force) {
    const closesAt = await refundClosesAt(row.liveCourseId);
    if (!isRefundable(row.enrolledAt, closesAt)) {
      throw new LiveCourseError("The refund window closed when the 3rd class started.");
    }
  }
  const amount = Math.round((Number(row.amountPaid) - Number(row.shortfallRefundAmount)) * 100) / 100;
  if (amount <= 0) throw new LiveCourseError("Nothing is left to refund on this enrolment.");

  const claimed = await db
    .updateTable("liveCourseEnrollments")
    .set({ refundRequestedAt: new Date(), refundId: `lc-refund-${row.id}`, updatedAt: new Date() })
    .where("id", "=", row.id)
    .where("status", "=", "enrolled")
    .where((eb) =>
      eb.or([eb("refundRequestedAt", "is", null), eb("refundRequestedAt", "<", new Date(Date.now() - 2 * 60000))])
    )
    .returning("id")
    .executeTakeFirst();
  if (!claimed) throw new LiveCourseError("A refund for this enrolment is already being processed.");

  let refund: { refundStatus: string };
  try {
    refund = await startLiveRefund({
      orderId: row.orderId,
      paymentMethod: row.paymentMethod,
      paymentTransactionId: row.paymentTransactionId,
      refundId: `lc-refund-${row.id}`,
      amount,
      note: "Live course refund",
      source: "live_course",
      createdBy: args.by,
    });
  } catch (error) {
    await db.updateTable("liveCourseEnrollments").set({ refundRequestedAt: null }).where("id", "=", row.id).execute();
    throw new LiveCourseError(`The refund could not be started: ${error instanceof Error ? error.message : "unknown error"}`);
  }

  await db.transaction().execute(async (trx) => {
    const updated = await trx
      .updateTable("liveCourseEnrollments")
      .set({
        status: "refunded",
        refundStatus: refund.refundStatus,
        refundAmount: amount.toFixed(2),
        refundedAt: new Date(),
        refundedBy: args.by,
        updatedAt: new Date(),
      })
      .where("id", "=", row.id)
      .where("status", "=", "enrolled")
      .returning("id")
      .executeTakeFirst();
    if (!updated) return;
    await trx
      .updateTable("liveCourses")
      .set((eb) => ({ enrolledCount: eb.fn<number>("greatest", [eb("enrolledCount", "-", 1), eb.val(0)]), updatedAt: new Date() }))
      .where("id", "=", row.liveCourseId)
      .execute();
    await trx
      .updateTable("orders")
      .set({
        status: "refunded",
        refundedAt: new Date(),
        refundReason: `Live course refund by ${args.by}. ${gatewayName(row.paymentMethod)} refund lc-refund-${row.id} (${refund.refundStatus}).`.slice(0, 500),
        updatedAt: new Date(),
      })
      .where("id", "=", row.orderId)
      .where("status", "=", "completed")
      .execute();
  });

  return { enrollmentId: row.id, amount, refundStatus: refund.refundStatus };
}

/**
 * Cancels a whole course and every scheduled class. Refunds are not made here: the caller runs
 * reconcileShortfallRefunds (liveCourseShortfall), which pays each student back for the min
 * classes that were not held, in full when none were.
 */
export async function cancelWholeCourse(args: {
  courseId: string;
  reason: string;
  by: string;
}): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const course = await trx.selectFrom("liveCourses").select(["id", "status"]).where("id", "=", args.courseId).forUpdate().executeTakeFirst();
    if (!course) throw new LiveCourseError("Live course not found.", 404);
    if (course.status === "cancelled") throw new LiveCourseError("This live course is already cancelled.");
    await trx
      .updateTable("liveCourses")
      .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: args.by, cancellationReason: args.reason, updatedAt: new Date() })
      .where("id", "=", course.id)
      .execute();
    await trx
      .updateTable("groupLessons")
      .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: args.by, cancellationReason: args.reason, updatedAt: new Date() })
      .where("liveCourseId", "=", course.id)
      .where("status", "=", "scheduled")
      .execute();
  });
}

export type CourseStudent = {
  studentId: number;
  name: string;
  email: string | null;
  mobileNumber: string | null;
  whatsappNumber: string | null;
  /** The teacher's TeachApp store the seat was bought on. */
  storeId: number | null;
};

/** One student, with the store their latest seat in this course was bought on. */
export async function courseStudent(courseId: string, studentId: number, exec: Exec = db): Promise<CourseStudent | null> {
  const row = await exec
    .selectFrom("students")
    .leftJoin("liveCourseEnrollments", (join) =>
      join.onRef("liveCourseEnrollments.studentId", "=", "students.id").on("liveCourseEnrollments.liveCourseId", "=", courseId)
    )
    .leftJoin("orders", "orders.id", "liveCourseEnrollments.orderId")
    .select([
      "students.id as studentId",
      "students.displayName as name",
      "students.email as email",
      "students.mobileNumber as mobileNumber",
      "students.whatsappNumber as whatsappNumber",
      "orders.storeId as storeId",
    ])
    .where("students.id", "=", studentId)
    .orderBy("liveCourseEnrollments.enrolledAt", "desc")
    .executeTakeFirst();
  return row ?? null;
}

export async function enrolledStudents(courseId: string, exec: Exec = db): Promise<CourseStudent[]> {
  return exec
    .selectFrom("liveCourseEnrollments")
    .innerJoin("students", "students.id", "liveCourseEnrollments.studentId")
    .leftJoin("orders", "orders.id", "liveCourseEnrollments.orderId")
    .select([
      "students.id as studentId",
      "students.displayName as name",
      "students.email as email",
      "students.mobileNumber as mobileNumber",
      "students.whatsappNumber as whatsappNumber",
      "orders.storeId as storeId",
    ])
    .where("liveCourseEnrollments.liveCourseId", "=", courseId)
    .where("liveCourseEnrollments.status", "=", "enrolled")
    .execute();
}
