/**
 * Runs before every /_api endpoint. Refuses calls that skip Cloudflare (testkart.floot.app, or
 * Floot's CDN reached directly): see helpers/apiOriginGuard.
 */

import { apiOriginGuard } from "../helpers/apiOriginGuard";

export function before(request: Request, _context: unknown, info: { route: string; method: string }) {
  const refused = apiOriginGuard(request, info.route);
  if (refused) return refused;
}
