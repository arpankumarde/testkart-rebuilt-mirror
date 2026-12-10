import { schema, OutputType } from "./create_POST.schema";
import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { verifyTurnstileToken } from "../../../helpers/verifyTurnstileToken";
import { getTrustedClientIp } from "../../../helpers/trustedClientIp";

const jsonError = (error: string, status: number) =>
  new Response(superjson.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });

/** Every comment needs a Turnstile token Cloudflare accepts; a missing TURNSTILE_SECRET_KEY refuses it. */
async function checkCaptcha(token: string | undefined, ip: string | null): Promise<Response | null> {
  if (!token) return jsonError("Please complete the security check before posting.", 400);
  const result = await verifyTurnstileToken(token, ip);
  if (result.status === "valid") return null;
  if (result.status === "not_configured") {
    return jsonError("Comments are temporarily unavailable. Please try again later.", 503);
  }
  switch (result.reason) {
    case "expired_or_reused":
      return jsonError("Your security check has expired. Please verify again and post.", 403);
    case "unreachable":
      return jsonError("We could not reach the security check service. Please try again in a moment.", 503);
    case "missing":
      return jsonError("Please complete the security check before posting.", 400);
    default:
      return jsonError("The security check failed. Please verify again and post.", 403);
  }
}

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    
    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const captchaRefusal = await checkCaptcha(input.turnstileToken, getTrustedClientIp(request));
    if (captchaRefusal) return captchaRefusal;
    
    // Ensure post exists and is actively published to prevent malicious deep injections
    const post = await db.selectFrom("blogPosts")
      .select("id")
      .where("id", "=", input.postId)
      .where("status", "=", "published")
      .executeTakeFirst();
      
    if (!post) {
      throw new Error("Post not found or not published.");
    }
    
    if (input.parentId) {
      const parent = await db.selectFrom("blogComments")
        .select("id")
        .where("id", "=", input.parentId)
        .where("postId", "=", input.postId)
        .where("status", "=", "approved")
        .executeTakeFirst();
        
      if (!parent) {
        throw new Error("Parent comment not found or not approved.");
      }
    }

    const comment = await db.insertInto("blogComments")
      .values({
        postId: input.postId,
        userId: user.id,
        content: input.content,
        parentId: input.parentId ?? null,
        status: "pending", // All submissions enter staging
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new Response(superjson.stringify({ success: true, comment } satisfies OutputType), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }
}