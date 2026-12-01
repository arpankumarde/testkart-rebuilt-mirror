import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import {
  campaignRequirements,
  campaignSlotLimit,
  isTaggedForExam,
  loadCampaignContent,
  measureContent,
} from "../../../helpers/teacherCampaign";
import {
  meetsCampaignCriteria,
  type CampaignClaimStatus,
  type CampaignContentType,
  type CampaignCriteria,
} from "../../../helpers/teacherCampaignRules";
import { schema, type BonusClaimAdminView, type OutputType } from "./bonus-claims_GET.schema";

const PAGE_SIZE = 25;

/** Whether the claim's test series or course still exists. Claims on permanently deleted content are not listed. */
const contentExists = (typeRef: string, idRef: string) =>
  sql<boolean>`CASE ${sql.ref(typeRef)}
    WHEN 'mock_test' THEN EXISTS (SELECT 1 FROM mock_tests ex_m WHERE ex_m.id = ${sql.ref(idRef)})
    WHEN 'course' THEN EXISTS (SELECT 1 FROM courses ex_c WHERE ex_c.id = ${sql.ref(idRef)})
    ELSE FALSE END`;

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const url = new URL(request.url);
    const parsed = schema.safeParse({
      status: url.searchParams.get("status") || undefined,
      kind: url.searchParams.get("kind") || undefined,
      page: url.searchParams.get("page") || undefined,
    });
    if (!parsed.success) return new Response(superjson.stringify({ error: "Invalid request" }), { status: 400 });
    const { status, kind, page } = parsed.data;
    const inKind = (ref: string) => sql<boolean>`${sql.ref(ref)} IN (SELECT id FROM teacher_campaigns WHERE kind = ${kind})`;

    let query = db
      .selectFrom("teacherCampaignClaims as c")
      .innerJoin("teachers as u", "u.id", "c.teacherId")
      .leftJoin("contentReviews as r", "r.id", "c.contentReviewId")
      .leftJoin("admins as a", "a.id", "c.decidedBy")
      .select([
        "c.id",
        "c.status",
        "c.amount",
        "c.campaignId",
        "c.contentType",
        "c.contentId",
        "c.teacherId",
        "c.criteriaAtClaim",
        "c.decisionNote",
        "c.reverseReason",
        "c.createdAt",
        "c.decidedAt",
        "c.reversedAt",
        "u.displayName as teacherName",
        "u.email as teacherEmail",
        "r.status as reviewStatus",
        "a.fullName as decidedByName",
      ])
      .where(contentExists("c.contentType", "c.contentId"));
    if (status !== "all") query = query.where("c.status", "=", status);
    if (kind !== "all") query = query.where(inKind("c.campaignId"));

    let countQuery = db
      .selectFrom("teacherCampaignClaims")
      .select(["status", (eb) => eb.fn.countAll<string>().as("count")])
      .where(contentExists("teacherCampaignClaims.contentType", "teacherCampaignClaims.contentId"));
    let creditedQuery = db
      .selectFrom("teacherCampaignClaims")
      .select(sql<string>`COALESCE(SUM(amount), 0)`.as("total"))
      .where("status", "=", "credited");
    if (kind !== "all") {
      countQuery = countQuery.where(inKind("campaignId"));
      creditedQuery = creditedQuery.where(inKind("campaignId"));
    }

    const [rows, countRows, creditedRow, creatorRow] = await Promise.all([
      query
        .orderBy(status === "claimed" ? "c.createdAt" : "c.updatedAt", status === "claimed" ? "asc" : "desc")
        .orderBy("c.id", "desc")
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE)
        .execute(),
      countQuery.groupBy("status").execute(),
      creditedQuery.executeTakeFirst(),
      db.selectFrom("teacherCampaigns").select("isActive").where("kind", "=", "creator").executeTakeFirst(),
    ]);

    const campaignIds = [...new Set(rows.map((r) => r.campaignId))];
    const campaigns =
      campaignIds.length > 0 ? await db.selectFrom("teacherCampaigns").selectAll().where("id", "in", campaignIds).execute() : [];
    const campaignById = new Map(campaigns.map((c) => [c.id, c]));

    const claims: BonusClaimAdminView[] = [];
    for (const row of rows) {
      const type = row.contentType as CampaignContentType;
      const campaign = campaignById.get(row.campaignId)!;
      const open = row.status === "claimed";
      const [content, criteriaNow, credited, tagged] = await Promise.all([
        loadCampaignContent(db, type, row.contentId),
        open ? measureContent(db, type, row.contentId, campaignRequirements(campaign)) : Promise.resolve(null),
        db
          .selectFrom("teacherCampaignClaims")
          .select((eb) => eb.fn.countAll<string>().as("count"))
          .where("campaignId", "=", row.campaignId)
          .where("teacherId", "=", row.teacherId)
          .where("contentType", "=", type)
          .where("status", "=", "credited")
          .executeTakeFirst(),
        open && campaign.kind === "exam" ? isTaggedForExam(db, campaign, row.contentId) : Promise.resolve(true),
      ]);
      if (!content) continue;
      claims.push({
        id: row.id,
        status: row.status as CampaignClaimStatus,
        amount: Number(row.amount),
        campaignTitle: campaign.title,
        contentType: type,
        contentId: row.contentId,
        contentTitle: content.title,
        live: content.live,
        teacherId: row.teacherId,
        teacherName: row.teacherName,
        teacherEmail: row.teacherEmail,
        reviewStatus: row.reviewStatus,
        criteriaAtClaim: row.criteriaAtClaim as CampaignCriteria,
        criteriaNow,
        meetsNow: criteriaNow ? meetsCampaignCriteria(criteriaNow, campaignRequirements(campaign)) : null,
        examTagMissing: !tagged,
        requirements: campaignRequirements(campaign),
        slots: { credited: Number(credited?.count ?? 0), limit: campaignSlotLimit(campaign, type) },
        decisionNote: row.decisionNote,
        reverseReason: row.reverseReason,
        decidedByName: row.decidedByName,
        createdAt: row.createdAt,
        decidedAt: row.decidedAt,
        reversedAt: row.reversedAt,
      });
    }

    const counts = { claimed: 0, credited: 0, declined: 0, reversed: 0 };
    let filteredTotal = 0;
    for (const row of countRows) {
      if (row.status in counts) counts[row.status as keyof typeof counts] = Number(row.count);
      if (status === "all" || row.status === status) filteredTotal += Number(row.count);
    }

    const output: OutputType = {
      claims,
      counts,
      creditedTotal: Number(creditedRow?.total ?? 0),
      currentPage: page,
      totalPages: Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE)),
      creatorBonusActive: Boolean(creatorRow?.isActive),
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error listing bonus claims:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = error instanceof Error && error.name === "NotAuthenticatedError" ? 401 : 500;
    return new Response(superjson.stringify({ error: message }), { status });
  }
}