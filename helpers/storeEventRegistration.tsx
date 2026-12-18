import type { Kysely } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { eventPhoneOf, registrationProblem } from "./storeEvents";
import type { SubmissionClientInfo } from "./submissionClientInfo";
import { StoreRefusal } from "./teacherStore";
import type { OutputType as RegistrationOutput } from "../endpoints/store/event/registration_GET.schema";
import type { InputType as RegisterInput } from "../endpoints/store/event/register_POST.schema";

const GONE = "This event is no longer available.";

/** The student's own registration for a store's published event, with the joining link once they have one. */
export async function loadStudentRegistration(
  input: { storeId: number; studentId: number; eventId: number },
  executor: Kysely<DB> = db
): Promise<RegistrationOutput> {
  const event = await executor
    .selectFrom("storeEvents")
    .select("joinUrl")
    .where("id", "=", input.eventId)
    .where("storeId", "=", input.storeId)
    .where("published", "=", true)
    .executeTakeFirst();
  if (!event) throw new StoreRefusal(GONE, 404);
  const registration = await executor
    .selectFrom("storeEventRegistrations")
    .select(["name", "email", "phone", "createdAt"])
    .where("eventId", "=", input.eventId)
    .where("studentId", "=", input.studentId)
    .executeTakeFirst();
  return registration ? { registration, joinUrl: event.joinUrl } : { registration: null, joinUrl: null };
}

/** Registers the student. Asking twice keeps the first registration, and the lock keeps the seat limit exact. */
export async function registerForStoreEvent(
  student: { storeId: number; studentId: number },
  input: RegisterInput,
  client: SubmissionClientInfo
): Promise<RegistrationOutput> {
  const phone = eventPhoneOf(input.phone);
  if (!phone) throw new StoreRefusal("Enter a valid mobile number.", 400);

  return db.transaction().execute(async (trx) => {
    const event = await trx
      .selectFrom("storeEvents")
      .select(["id", "startsAt", "endsAt", "registrationClosesAt", "capacity"])
      .where("id", "=", input.eventId)
      .where("storeId", "=", student.storeId)
      .where("published", "=", true)
      .forUpdate()
      .executeTakeFirst();
    if (!event) throw new StoreRefusal(GONE, 404);

    const mine = { ...student, eventId: event.id };
    const already = await loadStudentRegistration(mine, trx);
    if (already.registration) return already;
    const checkout=await trx.selectFrom("teachForms").select(["id","amount"]).where("eventId","=",event.id).executeTakeFirst();
    if(checkout && Number(checkout.amount)>0)throw new StoreRefusal("This event has a fee of ₹"+checkout.amount+". Reload the page to register and pay.",409);

    const { count } = await trx
      .selectFrom("storeEventRegistrations")
      .select((eb) => eb.fn.countAll<string>().as("count"))
      .where("eventId", "=", event.id)
      .executeTakeFirstOrThrow();
    const problem = registrationProblem(event, Number(count));
    if (problem) throw new StoreRefusal(problem, 409);

    await trx
      .insertInto("storeEventRegistrations")
      .values({ ...client, eventId: event.id, studentId: student.studentId, name: input.name, email: input.email, phone })
      .execute();
    return loadStudentRegistration(mine, trx);
  });
}