import {eventAmount,eventFormId} from "../../../helpers/teacherStoreEvents";
import type { OutputType } from "./list_GET.schema";
import { db } from "../../../helpers/db";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { registrationCount } from "../../../helpers/teacherStoreEvents";
import { loadBlogSite, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const [site, events] = await Promise.all([
      loadBlogSite(teacherId),
      db
        .selectFrom("storeEvents")
        .innerJoin("stores", "stores.id", "storeEvents.storeId")
        .select([
          "storeEvents.id",
          "storeEvents.title",
          "storeEvents.slug",
          "storeEvents.coverUrl",
          "storeEvents.startsAt",
          "storeEvents.endsAt",
          "storeEvents.registrationClosesAt",
          "storeEvents.isOnline",
          "storeEvents.venue",
          "storeEvents.capacity",
          "storeEvents.published",
          "storeEvents.updatedAt",
          registrationCount.as("registrations"),eventAmount.as("amount"),eventFormId.as("formId"),
        ])
        .where("stores.teacherId", "=", teacherId)
        .orderBy("storeEvents.startsAt", "desc")
        .orderBy("storeEvents.id", "desc")
        .execute(),
    ]);
    return storeJson({ site, events } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}