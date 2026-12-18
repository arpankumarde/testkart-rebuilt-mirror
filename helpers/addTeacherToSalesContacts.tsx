import { db } from "./db";
import { assignRelationshipManager } from "./relationshipManager";

/**
 * Backend-only helper function that adds a teacher to the sales_contacts table
 * if they don't already exist there, and gives them a relationship manager.
 *
 * Demo and contact enquiries can be saved before signup. When the
 * teacher later signs up, the newest such lead on their verified mobile number or email is
 * linked to the new account instead of adding a second pipeline row. Unverified contacts
 * never match, so nobody inherits a lead by typing someone else's number.
 */
export async function addTeacherToSalesContacts(userId: number): Promise<void> {
  try {
    const existing = await db
      .selectFrom("salesContacts")
      .select("id")
      .where("userId", "=", userId)
      .executeTakeFirst();

    if (!existing) {
      const teacher = await db
        .selectFrom("teachers")
        .select(["mobileNumber", "mobileVerified", "email", "emailVerified"])
        .where("id", "=", userId)
        .executeTakeFirst();
      const phone = teacher?.mobileVerified ? teacher.mobileNumber : null;
      const email = teacher?.emailVerified ? teacher.email?.trim().toLowerCase() : null;

      const demoLead =
        phone || email
          ? await db
              .selectFrom("salesContacts")
              .select("id")
              .where("userId", "is", null)
              .where("source","in",["demo_request","contact"])
              .where((eb) =>
                eb.or([
                  ...(phone ? [eb("leadPhone", "=", phone)] : []),
                  ...(email ? [eb("leadEmail", "=", email)] : []),
                ])
              )
              .orderBy("id", "desc")
              .executeTakeFirst()
          : undefined;

      if (demoLead) {
        await db
          .updateTable("salesContacts")
          .set({ userId, updatedAt: new Date() })
          .where("id", "=", demoLead.id)
          .where("userId", "is", null)
          .execute();
      } else {
        await db
          .insertInto("salesContacts")
          .values({
            userId,
            stage: "new",
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .execute();
      }
    }
  } catch (error) {
    // Silently fail - sales contact sync is non-critical to the main user flow
    console.error("Failed to add teacher to sales contacts:", error);
  }

  await assignRelationshipManager(userId);
}