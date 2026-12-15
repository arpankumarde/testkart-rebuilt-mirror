import superjson from "superjson";
import { schema, type OutputType } from "./active_GET.schema";
import { couponExpiry, guestCookieHeader, readGuestSessionId } from "../../helpers/spinWinServer";
import { buildCampaignView, isSpinEligible, loadActiveCampaign, readSpinViewer, spinErrorResponse } from "../../helpers/spinWinViewer";

/*
 * Teachers and admins get no campaign at all. A guest's cookie is re-sent with the campaign's expiry.
 * Without ?game= this is the wheel, which is what the mobile app asks for.
 */
export async function handle(request: Request) {
  try {
    const { game } = schema.parse({ game: new URL(request.url).searchParams.get("game") ?? undefined });
    const viewer = await readSpinViewer(request);
    const eligible = isSpinEligible(viewer);
    const campaign = eligible ? await loadActiveCampaign(game) : undefined;
    const output: OutputType = {
      active: campaign ? await buildCampaignView(campaign, request, viewer) : null,
      ...(eligible ? {} : { studentsOnly: true }),
    };
    const response = new Response(superjson.stringify(output), { headers: { "Cache-Control": "no-store" } });
    const guestSessionId = readGuestSessionId(request);
    if (campaign && guestSessionId) response.headers.append("Set-Cookie", guestCookieHeader(guestSessionId, couponExpiry(campaign)));
    return response;
  } catch (error) {
    return spinErrorResponse(error, "Failed to load the campaign");
  }
}
