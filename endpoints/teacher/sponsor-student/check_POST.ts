import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType, InputType } from "./check_POST.schema";
import superjson from "superjson";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { sponsorshipPrice } from "../../../helpers/sponsorshipPricing";
import { getTeacherPlatformFee } from "../../../helpers/getTeacherPlatformFee";
import { getFixedPriceEducationMarketplaceFee, getOrdinaryTestSeriesMarketplaceFee, getOrdinaryEducationBundleMarketplaceFee } from "../../../helpers/fixedPriceEducationMarketplaceFee";
import { getTeacherAvailableBalance } from "../../../helpers/getTeacherAvailableBalance";
import { courseDiscountPrice } from "../../../helpers/coursePricing";
import { productDiscountPrice } from "../../../helpers/digitalProductPricing";
import { resolveSponsorAccount } from "../../../helpers/sponsorStudentAccount";
import { getSponsorshipAccess, SPONSORSHIP_PLAN_REQUIRED_MESSAGE } from "../../../helpers/teacherPlanAccess";

type ContentInfo = {
  id: number;
  title: string;
  price: number;
  discountPrice: number | null;
  teacherId: number;
  isPublished: boolean;
  isFree: boolean;
};

async function resolveContent(
  contentType: InputType["contentType"],
  contentId: number
): Promise<ContentInfo | null> {
  if (contentType === "test") {
    const row = await db
      .selectFrom("mockTests")
      .select(["id", "title", "price", "discountPrice", "teacherId", "isPublished", "isFree"])
      .where("id", "=", contentId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      price: Number(row.price),
      discountPrice: row.discountPrice !== null && Number(row.discountPrice) > 0 ? Number(row.discountPrice) : null,
      teacherId: row.teacherId,
      isPublished: row.isPublished,
      isFree: row.isFree,
    };
  }

  if (contentType === "course") {
    const row = await db
      .selectFrom("courses")
      .select(["id", "title", "price", "discountPrice", "teacherId", "status"])
      .where("id", "=", contentId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      price: Number(row.price),
      discountPrice: courseDiscountPrice(row.price, row.discountPrice),
      teacherId: row.teacherId,
      isPublished: row.status === "published",
      isFree: Number(row.price) === 0,
    };
  }

  if (contentType === "product") {
    const row = await db
      .selectFrom("digitalProducts")
      .select(["id", "title", "price", "discountPrice", "teacherId", "isPublished"])
      .where("id", "=", contentId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      price: Number(row.price),
      discountPrice: productDiscountPrice(row.price, row.discountPrice),
      teacherId: row.teacherId,
      isPublished: row.isPublished ?? false,
      isFree: Number(row.price) === 0,
    };
  }

  if (contentType === "bundle") {
    const row = await db
      .selectFrom("courseBundles")
      .select(["id", "title", "price", "teacherId", "isPublished"])
      .where("id", "=", contentId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      price: Number(row.price),
      discountPrice: null,
      teacherId: row.teacherId,
      isPublished: row.isPublished,
      isFree: Number(row.price) === 0,
    };
  }

  return null;
}

async function checkExistingEnrollment(
  contentType: InputType["contentType"],
  contentId: number,
  studentId: number
): Promise<boolean> {
  if (contentType === "test") {
    // Check regular completed orders
    const existingOrder = await db
      .selectFrom("orderItems")
      .innerJoin("orders", "orderItems.orderId", "orders.id")
      .where("orders.userId", "=", studentId)
      .where("orderItems.mockTestId", "=", contentId)
      .where("orders.status", "=", "completed")
      .select("orders.id")
      .executeTakeFirst();

    if (existingOrder) return true;

    // Check sponsored enrollments - only count completed ones
    const existingSponsorship = await db
      .selectFrom("teacherSponsoredEnrollments as tse")
      .leftJoin("orders", "tse.orderId", "orders.id")
      .where("tse.studentId", "=", studentId)
      .where("tse.mockTestId", "=", contentId)
      .where((eb) =>
        eb.or([
          eb("tse.paymentMethod", "!=", "online_pending"),
          eb("orders.status", "=", "completed"),
        ])
      )
      .select("tse.id")
      .executeTakeFirst();

    return !!existingSponsorship;
  }

  if (contentType === "course") {
    const existing = await db
      .selectFrom("courseEnrollments")
      .where("studentId", "=", studentId)
      .where("courseId", "=", contentId)
      .select("id")
      .executeTakeFirst();
    return !!existing;
  }

  if (contentType === "product") {
    const existing = await db
      .selectFrom("digitalProductPurchases")
      .where("studentId", "=", studentId)
      .where("productId", "=", contentId)
      .select("id")
      .executeTakeFirst();
    return !!existing;
  }

  if (contentType === "bundle") {
    const existing = await db
      .selectFrom("bundleEnrollments")
      .where("studentId", "=", studentId)
      .where("bundleId", "=", contentId)
      .select("id")
      .executeTakeFirst();
    return !!existing;
  }

  return false;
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

    if (user.role !== "admin") {
      const access = await getSponsorshipAccess(effectiveTeacherId);
      if (!access.allowed) {
        return new Response(
          superjson.stringify({ error: access.message ?? SPONSORSHIP_PLAN_REQUIRED_MESSAGE }),
          { status: 403 }
        );
      }
    }

    const json = superjson.parse<InputType>(await request.text());
    const input = schema.parse(json);

    const errors: string[] = [];
    let userCreationMessage: string | undefined;

    // 1. Resolve the account: every match is read, and only an active student account is eligible.
    const account = await resolveSponsorAccount(db, input.identifier, input.studentUserId);

    if (account.kind === "invalid") {
      return new Response(superjson.stringify({ error: account.message }), { status: 400 });
    }

    const studentUser = account.kind === "student" ? account.student : undefined;
    const userExists = account.kind !== "not_found";

    if (account.kind === "not_student") {
      errors.push(account.message);
    }

    if (account.kind === "not_found") {
      userCreationMessage = `No account uses this ${account.isEmail ? "email" : "mobile number"}. A new student account will be created.`;
    }

    // 2. Get Content Details
    const content = await resolveContent(input.contentType, input.contentId);

    if (!content) {
      return new Response(
        superjson.stringify({ error: "Content not found" }),
        { status: 404 }
      );
    }

    // Validate ownership
    if (content.teacherId !== effectiveTeacherId && user.role !== "admin") {
      errors.push("You do not own this content.");
    }

    // Validate published status
    if (!content.isPublished) {
      errors.push("This content is not published.");
    }

    // Validate price
    if (content.isFree || content.price === 0) {
      errors.push("Cannot sponsor free content.");
    }

    // 3. Check if the resolved student is already enrolled
    if (studentUser) {
      const alreadyEnrolled = await checkExistingEnrollment(
        input.contentType,
        input.contentId,
        studentUser.id
      );
      if (alreadyEnrolled) {
        errors.push(`${studentUser.displayName} is already enrolled in this content.`);
      }
    }

    const rate = input.contentType === "course" ? await getFixedPriceEducationMarketplaceFee("course", effectiveTeacherId)
      : input.contentType === "product" ? await getFixedPriceEducationMarketplaceFee("digital_product", effectiveTeacherId)
      : input.contentType === "test" ? await getOrdinaryTestSeriesMarketplaceFee(input.contentId, effectiveTeacherId)
      : input.contentType === "bundle" ? await getOrdinaryEducationBundleMarketplaceFee(input.contentId, effectiveTeacherId)
      : await getTeacherPlatformFee(effectiveTeacherId);
    const cost = sponsorshipPrice(content.price, content.discountPrice, rate);
    const testPrice = cost.testPrice;
    const availableBalance = teacherRole === "manager" ? 0 : (await getTeacherAvailableBalance(effectiveTeacherId)).availableBalance;
    const hasSufficientBalance = teacherRole !== "manager" && availableBalance >= cost.commissionAmount;

    // Construct Response
    const responseData: OutputType = {
      isValid: errors.length === 0 && (account.kind === "student" || account.kind === "not_found"),
      ...(userCreationMessage && { message: userCreationMessage }),
      user: {
        status: account.kind,
        ...(account.kind === "not_student" || account.kind === "multiple_students"
          ? { statusMessage: account.message }
          : {}),
        ...(account.kind === "multiple_students" || (account.kind === "student" && account.candidates)
          ? { candidates: account.candidates }
          : {}),
        exists: userExists,
        id: studentUser?.id,
        name: studentUser?.displayName,
        isStudent: !!studentUser,
        phoneNumber: studentUser?.mobileNumber ?? account.phone,
        email: studentUser?.email ?? account.email,
      },
      content: {
        title: content.title,
        price: testPrice,
        isFree: content.isFree,
        contentType: input.contentType,
      },
      cost,
      teacher: {
        availableBalance,
        hasSufficientBalance,
        requiresPayment: cost.commissionAmount > 0,
      },
      isFreeEnrollment: cost.commissionAmount === 0,
      errors: errors.length > 0 ? errors : undefined,
    };

    return new Response(superjson.stringify(responseData));

  } catch (error) {
    console.error("Error checking student sponsorship:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: "Not authenticated" }), {
        status: 401,
      });
    }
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
