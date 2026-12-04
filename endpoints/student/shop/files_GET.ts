import { db } from "../../../helpers/db";
import { activeAccessSql } from "../../../helpers/accessPlansServer";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./files_GET.schema";
import superjson from "superjson";
import { loadNoteOutline } from "../../../helpers/digitalProductContents";
import { canBuyerDownload } from "../../../helpers/downloadRequests";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user } = await getServerUserSession(request);
    
    const url = new URL(request.url);
    const queryParams = Object.fromEntries(url.searchParams.entries());
    const input = schema.parse(queryParams);

    // Verify purchase
    const purchase = await db
      .selectFrom("digitalProductPurchases")
      .innerJoin("digitalProducts", "digitalProducts.id", "digitalProductPurchases.productId")
      .select(["digitalProductPurchases.id", "digitalProducts.allowDownload"])
      .where("digitalProductPurchases.productId", "=", input.productId)
      .where("digitalProductPurchases.studentId", "=", user.id)
      .where(activeAccessSql("digitalProductPurchases.accessExpiresAt"))
      .executeTakeFirst();

    if (!purchase) {
      return new Response(
        superjson.stringify({ error: "Purchase not found or unauthorized" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    // Query files, leaving out secure attributes like fileUrl and fileId
    const files = await db
      .selectFrom("digitalProductFiles")
      .select(["id", "title", "fileSizeBytes", "pageCount", "orderIndex", "sectionId"])
      .where("productId", "=", input.productId)
      .orderBy("orderIndex", "asc")
      .execute();

    // Mapping to parse fileSizeBytes since Kysely might return it as a string for int8
    const outputFiles = files.map(f => ({
      id: f.id,
      title: f.title,
      fileSizeBytes: f.fileSizeBytes ? Number(f.fileSizeBytes) : null,
      pageCount: f.pageCount,
      orderIndex: f.orderIndex,
      sectionId: f.sectionId,
    }));
    const outline = await loadNoteOutline(db, input.productId);

    return new Response(
      superjson.stringify({
        files: outputFiles,
        sections: outline.sections,
        texts: outline.texts,
        allowDownload: canBuyerDownload(purchase.allowDownload),
      } satisfies OutputType),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Error fetching product files:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(
      superjson.stringify({ error: "Failed to fetch files", details: errorMessage }),
      { status: error instanceof Error && error.name === "ZodError" ? 400 : 500, headers: { "Content-Type": "application/json" } }
    );
  }
}