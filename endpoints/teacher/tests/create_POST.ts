import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { slugify } from "../../../helpers/slugify";
import { primaryExamFields, resolveExamSelection, saveContentExams } from "../../../helpers/contentExams";
import { schema, OutputType } from "./create_POST.schema";
import superjson from "superjson";
import { DEFAULT_CONTENT_VISIBILITY } from "../../../helpers/contentVisibility";
import { sanitizeHtml } from "../../../helpers/sanitizeHtml";
import { languagesSummary, normalizeLanguages } from "../../../helpers/itemLanguages";
import { customAlphabet } from "nanoid";
import { minimumPriceError } from "../../../helpers/minimumPrice";
 
async function generateUniqueSlug(baseTitle: string): Promise<string> {
  const baseSlug = slugify(baseTitle);
  const generateId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 8);

  let candidateSlug = `${baseSlug}-${generateId()}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const existingTest = await db
      .selectFrom("mockTests")
      .select("id")
      .where("slug", "=", candidateSlug)
      .executeTakeFirst();

    if (!existingTest) {
      return candidateSlug;
    }

    candidateSlug = `${baseSlug}-${generateId()}`;
  }

  throw new Error("Failed to generate a unique slug after multiple attempts. Please try again.");
}
 
 


export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);

    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const priceError = minimumPriceError("test", input);
    if (priceError) {
      return new Response(superjson.stringify({ error: priceError }), { status: 400 });
    }

    const exams = (await resolveExamSelection({ examNames: input.examNames, examName: input.examName })) ?? [];

    // Generate unique slug from title
    const slug = await generateUniqueSlug(input.title);

       const newTest = await db
      .insertInto("mockTests")
      .values({
        teacherId: effectiveTeacherId,
        creatorName: user.displayName,
        title: input.title,
        slug: slug,
        description: input.description,
        visibility: input.visibility ?? DEFAULT_CONTENT_VISIBILITY,
        ...primaryExamFields(exams),
        subject: JSON.stringify(input.subjects || []),
        price: input.price.toString(),
        discountPrice: input.discountPrice !== null && input.discountPrice !== undefined ? input.discountPrice.toString() : null,
        isFree: input.isFree,
        thumbnailUrl: input.thumbnailUrl || null,
        thumbnailFileId: input.thumbnailFileId || null,
        introVideoUrl: input.introVideoUrl ?? null,
        introVideoFileId: input.introVideoFileId ?? null,
        ...(input.languages?.length
          ? { languages: normalizeLanguages(input.languages), language: languagesSummary(input.languages) }
          : { language: input.language }),
        whatYouLearn: input.whatYouLearn ? JSON.stringify(input.whatYouLearn) : null,
        requirements: input.requirements ? JSON.stringify(input.requirements) : null,
        longDescription: input.longDescription ? sanitizeHtml(input.longDescription) : null,
        isPublished: false, // Always created as unpublished
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    if (exams.length > 0) await saveContentExams(db, "mock_test", newTest.id, exams);

    const output: OutputType = {
      ...newTest,
      price: Number(newTest.price),
      rating: newTest.rating ? Number(newTest.rating) : null,
      discountPrice: newTest.discountPrice ? Number(newTest.discountPrice) : null,
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error creating mock test:", error);
    if (error instanceof Error) {
      return new Response(superjson.stringify({ error: error.message }), {
        status: 400,
      });
    }
    return new Response(
      superjson.stringify({ error: "An unknown error occurred" }),
      { status: 500 }
    );
  }
}