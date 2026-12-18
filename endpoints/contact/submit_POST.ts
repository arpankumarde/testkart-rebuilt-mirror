 import { db } from "../../helpers/db";
import { linkEnquiry } from "../../helpers/linkSalesEnquiry";
 import { schema, OutputType } from "./submit_POST.schema";
import { sendTemplateEmail, ADMIN_EMAIL } from "../../helpers/sendTemplateEmail";
import { verifyTurnstileToken } from "../../helpers/verifyTurnstileToken";
import { getTrustedClientIp } from "../../helpers/trustedClientIp";
 import superjson from "superjson";
 import { ZodError } from "zod";
 
const jsonError = (error: string, status: number) =>
  new Response(superjson.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });

/**
 * Every message needs a Turnstile token that Cloudflare accepts, since each one emails the
 * address typed into the form. A missing TURNSTILE_SECRET_KEY refuses the message rather than
 * skipping the check.
 */
async function checkCaptcha(token: string | undefined, ip: string | null): Promise<Response | null> {
  if (!token) return jsonError("Please complete the security check before sending.", 400);
  const result = await verifyTurnstileToken(token, ip);
  if (result.status === "valid") return null;
  if (result.status === "not_configured") {
    return jsonError("The contact form is temporarily unavailable.", 503);
  }
  switch (result.reason) {
    case "expired_or_reused":
      return jsonError("Your security check has expired. Please send again.", 403);
    case "unreachable":
      return jsonError("We could not reach the security check service.", 503);
    case "missing":
      return jsonError("Please complete the security check before sending.", 400);
    default:
      return jsonError("The security check failed. Please verify again and send.", 403);
  }
}

export async function handle(request: Request) {
  try {
    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    const captchaRefusal = await checkCaptcha(validatedInput.turnstileToken, getTrustedClientIp(request));
    if (captchaRefusal) return captchaRefusal;

    const phone = validatedInput.phone || null;
    const source = validatedInput.source ?? null;
    const subject = source === "white-label" ? "White-label request" : validatedInput.subject;
    const adminMessage = [source === "white-label" ? "[White-label request]" : null, phone ? `Phone: +91 ${phone}` : null, validatedInput.message].filter(Boolean).join("\n");

    const result = await db
      .insertInto("contactSubmissions")
      .values({
        name: validatedInput.name,
        email: validatedInput.email,
        phone,
        subject,
        source,
        message: validatedInput.message,
        status: "new",
        salesRequested: validatedInput.salesRequested === true,
        createdAt: new Date(),
      })
       .returning("id")
       .executeTakeFirstOrThrow();
    if(source==="white-label" || validatedInput.salesRequested){
      await linkEnquiry("contact", result.id, request).catch(()=>console.warn("Contact awaits pipeline sync",result.id));
    }
 
        await Promise.all([
      sendTemplateEmail("contact_form_acknowledgment", validatedInput.email, {
        name: validatedInput.name,
        messagePreview: validatedInput.message.substring(0, 100),
      }).catch(err => console.error("Failed to send contact acknowledgment email:", err)),
      sendTemplateEmail("contact_form_admin_alert", ADMIN_EMAIL, {
        name: validatedInput.name,
        email: validatedInput.email,
        phone: phone ? `+91 ${phone}` : "",
        // The template body shows only {{message}}, so the phone rides on it.
        message: adminMessage,
      }).catch(err => console.error("Failed to send admin alert email:", err)),
    ]);

     return new Response(
       superjson.stringify({
         success: true,
        submissionId: result.id,
      } satisfies OutputType),
      {
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Failed to submit contact form:", error);
    if (error instanceof ZodError) {
      return new Response(
        superjson.stringify({ error: "Invalid input provided", details: error.errors }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
