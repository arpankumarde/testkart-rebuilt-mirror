import superjson from "superjson";
import type { OutputType } from "./status_GET.schema";
import { hasAppleIdentity } from "../../../helpers/appleAccount";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    return new Response(superjson.stringify({ connected: await hasAppleIdentity(user.id) } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    }
    console.error("Reading the Apple connection failed:", error);
    return new Response(superjson.stringify({ error: "Could not read the Apple connection" }), { status: 500 });
  }
}
