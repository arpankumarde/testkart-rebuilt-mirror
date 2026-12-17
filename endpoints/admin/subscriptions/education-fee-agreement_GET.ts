import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, type OutputType } from "./education-fee-agreement_GET.schema";
import { getEducationAgreementSubscription } from "../../../helpers/getEducationAgreementSubscription";
import { agreementExpiryStatus, type AgreementExpiryMode } from "../../../helpers/educationAgreementExpiry";
export async function handle(request: Request) {
  try {
    await getAdminServerSessionOrThrow(request);
    const { teacherId } = schema.parse({ teacherId: new URL(request.url).searchParams.get("teacherId") });
    const [row, currentSubscription] = await Promise.all([
      db.selectFrom("teacherEducationFeeAgreements").select(["marketplaceRate", "websiteAppRate", "note", "expiryMode", "expiresAt", "subscriptionId", "websiteApproved", "appApproved", "createdAt"])
        .where("teacherId", "=", teacherId).where("createdAt", "<=", new Date()).orderBy("id", "desc").executeTakeFirst(),
      getEducationAgreementSubscription(teacherId),
    ]);
    const expiryMode = (row?.expiryMode ?? "none") as AgreementExpiryMode;
    const expiresAt = row?.expiresAt ?? null;
    const subscriptionId = row?.subscriptionId ?? null;
    const output: OutputType = { marketplace: row?.marketplaceRate == null ? null : Number(row.marketplaceRate),
      websiteApp: row?.websiteAppRate == null ? null : Number(row.websiteAppRate), note: row?.note ?? "",
      expiryMode, expiresAt, subscriptionId, currentSubscription, websiteApproved: row?.websiteApproved ?? false, appApproved: row?.appApproved ?? false, createdAt: row?.createdAt ?? null,
      status: agreementExpiryStatus({ expiryMode, expiresAt, subscriptionId, currentSubscriptionId: currentSubscription?.id ?? null }) };
    return new Response(superjson.stringify(output), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return new Response(superjson.stringify({ error: "Could not load agreement." }), { status: 400 });
  }
}