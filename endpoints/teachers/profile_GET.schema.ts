import { z } from "zod";
import superjson from "superjson";
import { TestListItem } from "../tests/list_GET.schema";
import { LiveTestListItem } from "../live-tests/list_GET.schema";
import { CourseListItem } from "../courses/list_GET.schema";
import { ShopProductListItem } from "../shop/list_GET.schema";
import { TeacherPublicProfile, WorkExperience } from "../../helpers/teacherProfileTypes";
import type { TeacherProfileBundle } from "../../helpers/loadTeacherProfileBundles";
import type { TeacherOrganization } from "../../helpers/loadTeacherOrganization";
import type { FeaturedResourceRef } from "../../helpers/teacherFeaturedShared";

export const schema = z.object({
  teacherSlug: z.string(),
});

export type InputType = z.infer<typeof schema>;

export type { TeacherPublicProfile, WorkExperience, TestListItem, LiveTestListItem, CourseListItem, ShopProductListItem, TeacherProfileBundle, TeacherOrganization };

export type OutputType = {
  badgeLevel?: string | null;
  reviewHighlights?:import("../experts/reviews_GET.schema").OutputType;
  teacher: TeacherPublicProfile;
  courses: CourseListItem[];
  tests: TestListItem[];
  liveTests: LiveTestListItem[];
  products: ShopProductListItem[];
  // Optional so a profile cached before bundles were added still renders.
  bundles?: TeacherProfileBundle[];
  // Every exam the teacher's published items are listed under, primary and other.
  examNames?: string[];
  // Follow feature: optional so a cached response from before this shipped still renders.
  followerCount?: number;
  isFollowing?: boolean;
  // The approved, active organisation the teacher belongs to. Optional for the
  // same cached-response reason; the mobile app does not read it.
  organization?: TeacherOrganization | null;
  // The teacher's hand-picked Featured resources in order; empty means the
  // automatic mix. Picks that are no longer on the page are skipped by the view.
  // Optional for cached responses; the mobile app does not read it.
  featured?: FeaturedResourceRef[];
};

export const getTeachersProfile = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const params = new URLSearchParams({
    teacherSlug: validatedInput.teacherSlug,
  });

  const result = await fetch(`/_api/teachers/profile?${params.toString()}`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    try {
      const errorObject = superjson.parse<{ error: string }>(
        await result.text()
      );
      throw new Error(errorObject.error);
    } catch (e) {
      throw new Error(`Request failed with status ${result.status}`);
    }
  }

  return superjson.parse<OutputType>(await result.text());
};