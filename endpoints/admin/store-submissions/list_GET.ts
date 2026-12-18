import superjson from "superjson";
import { ZodError } from "zod";
import { ForbiddenError, getAdminServerSessionOrThrow, NotAuthenticatedError } from "../../../helpers/getAdminSession";
import { loadStoreSubmissions } from "../../../helpers/storeSubmissionsQuery";
import { schema } from "./list_GET.schema";

const respond = (data: unknown, status = 200) =>
  new Response(superjson.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
  });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const input = schema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return respond(await loadStoreSubmissions(input));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return respond({ error: "Please sign in." }, 401);
    if (error instanceof ForbiddenError) return respond({ error: error.message }, 403);
    if (error instanceof ZodError) return respond({ error: "Check the filters and try again." }, 400);
    console.error("Failed to load store submissions:", error);
    return respond({ error: "Could not load the submissions. Please try again." }, 500);
  }
}