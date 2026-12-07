import superjson from "superjson";
import { getUploaderSession } from "../../helpers/getUploaderSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { schema, OutputType } from "./report-failure_POST.schema";

/**
 * Logs why a browser could not send a file to storage (or, with reason "read", could not read
 * the picked file at all), and whether it then moved to the upload relay, so support can see
 * the real reason. Signed-in uploaders only; nothing is stored in the database.
 */
export async function handle(request: Request) {
  try {
    const session = await getUploaderSession(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const who =
      session.kind === "user"
        ? `user ${session.user.id} (account ${session.ownerUserId})`
        : `admin ${session.admin.id}`;
    const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 300);
    console.error(
      `[upload/report-failure] ${who}: ${input.reason}${input.status ? ` ${input.status}` : ""} ` +
        `on ${input.route} route sending ${input.contentType} (${input.fileSize} bytes) to ${input.folder}; ` +
        `online=${input.online} connection=${input.connectionType ?? "unknown"} ua="${userAgent}"`
    );
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "User not authenticated" }), { status: 401 });
    }
    return new Response(superjson.stringify({ error: "Invalid report" }), { status: 400 });
  }
}
