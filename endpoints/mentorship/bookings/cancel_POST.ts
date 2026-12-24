import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./cancel_POST.schema";
import { sendEmail } from "../../../helpers/sendEmail";
import { emailTemplatesExtra } from "../../../helpers/emailTemplatesExtra";
import { isLateForStudent, returnCredit, spendCredit } from "../../../helpers/livePackages";
import { recordSessionEvent } from "../../../helpers/liveSessionLifecycle";
import { liveBookingStoreId } from "../../../helpers/liveSaleStore";
import { loadStoreEmailBrand } from "../../../helpers/storeEmail";
import { storeSender } from "../../../helpers/storeEmailBrand";
import superjson from "superjson";

/**
 * Paid classes (those with a live_class_credits row) follow the package rules: a student who
 * cancels at least FREE_CANCELLATION_CUTOFF_HOURS ahead gets the class back (a package class waits
 * to be rescheduled, a trial's price goes to the live class balance); later than that the class is
 * charged and the teacher is paid. A teacher or admin cancel always gives the class back.
 */
export async function handle(request: Request) {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const booking = await db
      .selectFrom("mentorshipBookings")
      .innerJoin("students as student", "student.id", "mentorshipBookings.studentId")
      .innerJoin("teachers as teacher", "teacher.id", "mentorshipBookings.teacherId")
      .select([
        "mentorshipBookings.id",
        "mentorshipBookings.studentId",
        "mentorshipBookings.teacherId",
        "mentorshipBookings.status",
        "mentorshipBookings.scheduledAt",
        "mentorshipBookings.durationMinutes",
        "mentorshipBookings.isTrial",
        "mentorshipBookings.creditId",
        "student.email as studentEmail",
        "student.displayName as studentName",
        "teacher.email as teacherEmail",
        "teacher.displayName as teacherName",
      ])
      .where("mentorshipBookings.id", "=", input.bookingId)
      .executeTakeFirst();

    if (!booking) {
      return new Response(superjson.stringify({ error: "Booking not found" }), { status: 404 });
    }

    const isStudent = user.role === "student" && booking.studentId === user.id;
    const isTeacher = user.role === "teacher" && booking.teacherId === effectiveTeacherId;
    const isAdmin = user.role === "admin";
    if (!isStudent && !isTeacher && !isAdmin) {
      return new Response(superjson.stringify({ error: "You cannot cancel this booking." }), { status: 403 });
    }

    if (booking.status !== "scheduled") {
      return new Response(superjson.stringify({ error: `This booking is already ${booking.status}.` }), { status: 400 });
    }

    const cancelledBy = isAdmin ? "admin" : isTeacher ? "teacher" : "student";
    const charged = isStudent && !!booking.creditId && isLateForStudent(new Date(booking.scheduledAt));
    const now = new Date();

    // Conditional on "scheduled", so a cancel racing the sweep (or another cancel) cannot revive a settled credit.
    const creditOutcome = await db.transaction().execute(async (trx) => {
      const updated = await trx
        .updateTable("mentorshipBookings")
        .set({
          status: "cancelled",
          cancellationReason: input.reason,
          cancelledAt: now,
          cancelledBy,
          ...(booking.creditId ? { earningStatus: charged ? "earned" : "void" } : {}),
          updatedAt: now,
        })
        .where("id", "=", input.bookingId)
        .where("status", "=", "scheduled")
        .returning("id")
        .executeTakeFirst();
      if (!updated) throw new Error("This booking is no longer scheduled.");
      await recordSessionEvent(trx, {
        kind: "booking",
        id: input.bookingId,
        from: "scheduled",
        to: "cancelled",
        actor: { type: isAdmin ? "admin" : isTeacher ? "teacher" : "learner", id: user.id, label: user.displayName ?? null },
        reason: input.reason,
      });
      if (!booking.creditId) return null;
      if (charged) return (await spendCredit(trx, booking.creditId)) ? ("spent" as const) : null;
      return returnCredit(trx, booking.creditId);
    });

    const sessionLabel = `${booking.isTrial ? "Trial " : ""}1:1 session (${booking.durationMinutes} min)`;
    try {
      if (booking.studentEmail) {
        const store = await loadStoreEmailBrand(await liveBookingStoreId(booking.id));
        const tmpl = emailTemplatesExtra.mentorshipBookingCancelled(
          booking.studentName,
          booking.teacherName,
          sessionLabel,
          booking.scheduledAt,
          input.reason,
          true,
          store
        );
        await sendEmail({ to: booking.studentEmail, ...tmpl, ...storeSender(store) });
      }
      if (booking.teacherEmail) {
        const tmpl = emailTemplatesExtra.mentorshipBookingCancelled(
          booking.teacherName,
          booking.studentName,
          sessionLabel,
          booking.scheduledAt,
          input.reason,
          false
        );
        await sendEmail({ to: booking.teacherEmail, ...tmpl });
      }
    } catch (emailError) {
      console.error("Failed to send mentorship cancellation emails:", emailError);
    }

    const output: OutputType = { success: true, credit: creditOutcome };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Failed to cancel mentorship booking:", error);
    const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), { status: 400 });
  }
}
