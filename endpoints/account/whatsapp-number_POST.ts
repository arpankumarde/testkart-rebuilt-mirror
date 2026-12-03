import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { queueWaplifyContactSync } from "../../helpers/syncWaplifyContact";
import { indianMobileDigits } from "../../helpers/whatsappNumber";
import { schema, OutputType } from "./whatsapp-number_POST.schema";

/**
 * Sets or clears the signed-in student's or teacher's separate WhatsApp number. Optional:
 * when it is empty, or the same as the mobile number, the column stays null and WhatsApp
 * goes to the mobile number. The Waplify contact is re-synced so it follows the new number.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    if (user.role !== "student" && user.role !== "teacher") {
      return new Response(superjson.stringify({ error: "WhatsApp numbers are for student and teacher accounts." }), {
        status: 403,
      });
    }

    const input = schema.parse(superjson.parse(await request.text()));
    const raw = input.whatsappNumber?.trim() ?? "";
    let whatsappNumber: string | null = null;
    if (raw) {
      whatsappNumber = indianMobileDigits(raw);
      if (!whatsappNumber) {
        return new Response(superjson.stringify({ error: "Enter a valid 10-digit Indian mobile number." }), {
          status: 400,
        });
      }
      if (whatsappNumber === indianMobileDigits(user.mobileNumber)) whatsappNumber = null;
    }

    const table = user.role === "student" ? "students" : "teachers";
    await db
      .updateTable(table)
      .set({ whatsappNumber, updatedAt: new Date() })
      .where("id", "=", user.id)
      .execute();

    if (whatsappNumber !== (user.whatsappNumber ?? null)) {
      await queueWaplifyContactSync(user.id);
    }

    const output: OutputType = { whatsappNumber };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    }
    if (error instanceof ZodError || error instanceof SyntaxError) {
      return new Response(superjson.stringify({ error: "Enter a valid 10-digit Indian mobile number." }), {
        status: 400,
      });
    }
    console.error("Error saving WhatsApp number:", error);
    return new Response(superjson.stringify({ error: "Could not save your WhatsApp number." }), { status: 500 });
  }
}