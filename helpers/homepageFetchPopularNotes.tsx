import { sql } from "kysely";
import { db } from "./db";
import { sanitizeUrl } from "./sanitizeUrl";
import { productDiscountPrice, productEffectivePriceSql } from "./digitalProductPricing";
import { HomepageNoteItem } from "../endpoints/homepage/data_GET.schema";
import {
  homepageGuaranteedPicks,
  HOMEPAGE_FINISHED_EXAMS,
  SARKARI_PATHSHALA_TEACHER_ID,
} from "./homepageGuaranteedPicks";

/**
 * The homepage's "Popular study notes": paid notes only, ranked by recent purchases, then views,
 * with at least 3 from Sarkari Pathshala among the first 4 (all that phones show).
 */
export async function homepageFetchPopularNotes(): Promise<HomepageNoteItem[]> {
  const [ranked, sarkari] = await Promise.all([
    fetchRankedNotes(),
    fetchRankedNotes(SARKARI_PATHSHALA_TEACHER_ID),
  ]);
  return homepageGuaranteedPicks(ranked, sarkari, 3, 4);
}

async function fetchRankedNotes(teacherId?: number): Promise<HomepageNoteItem[]> {
  const notes = await db
    .selectFrom("digitalProducts")
    .innerJoin("teachers", "teachers.id", "digitalProducts.teacherId")
    .$if(teacherId !== undefined, (qb) => qb.where("digitalProducts.teacherId", "=", teacherId!))
    .where("digitalProducts.status", "=", "published")
    .where(sql<string>`COALESCE(digital_products.exam_name, '')`, "not in", HOMEPAGE_FINISHED_EXAMS)
    .where("digitalProducts.isPublished", "=", true)
    .where("digitalProducts.visibility", "=", "public")
    .where(productEffectivePriceSql, ">", sql<string>`0`)
    .select((eb) => [
      "digitalProducts.id",
      "digitalProducts.title",
      "digitalProducts.slug",
      "digitalProducts.thumbnailUrl",
      "digitalProducts.price",
      "digitalProducts.discountPrice",
      "digitalProducts.totalPurchases",
      "digitalProducts.rating",
      "digitalProducts.reviewsCount",
      "digitalProducts.pageCount",
      "digitalProducts.views",
      "digitalProducts.examName",
      "teachers.displayName as teacherName",
      "teachers.slug as teacherSlug",
      "teachers.avatarUrl as teacherAvatarUrl",
      "teachers.tagline as teacherTagline",
      "teachers.yearsOfExperience as teacherYearsOfExperience",
      "teachers.isVerified as teacherIsVerified",
      sql<number>`(SELECT COUNT(*) FROM digital_product_purchases WHERE product_id = digital_products.id AND purchased_at > NOW() - INTERVAL '7 days') * 3 + (SELECT COUNT(*) FROM digital_product_purchases WHERE product_id = digital_products.id AND purchased_at > NOW() - INTERVAL '30 days')`.as("recentActivityScore"),
    ])
    .orderBy("recentActivityScore", "desc")
    .orderBy(sql`COALESCE(digital_products.views, 0)`, "desc")
    .limit(8)
    .execute();

  return notes.map((n) => ({
    id: n.id,
    title: n.title,
    slug: n.slug,
    thumbnailUrl: n.thumbnailUrl || null,
    price: Number(n.price),
    discountPrice: productDiscountPrice(n.price, n.discountPrice),
    totalPurchases: n.totalPurchases || 0,
    rating: n.rating != null ? Number(n.rating) : null,
    reviewsCount: Number(n.reviewsCount ?? 0),
    pageCount: n.pageCount,
    teacherName: n.teacherName,
    teacherSlug: n.teacherSlug,
    teacherAvatarUrl: sanitizeUrl(n.teacherAvatarUrl),
    teacherTagline: n.teacherTagline,
    teacherYearsOfExperience: n.teacherYearsOfExperience,
    teacherIsVerified: n.teacherIsVerified,
      views: Number(n.views ?? 0),
   examName: n.examName ?? null,
  }));
}