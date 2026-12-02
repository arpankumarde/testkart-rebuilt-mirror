import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { getHomepageData } from "../endpoints/homepage/data_GET.schema";
import { getTestsList } from "../endpoints/tests/list_GET.schema";
import { getCoursesList } from "../endpoints/courses/list_GET.schema";
import { getShopProductsList } from "../endpoints/shop/list_GET.schema";
import { getBundlesList } from "../endpoints/bundles/list_GET.schema";
import { getCatalogueFeatured } from "../endpoints/catalogue/featured_GET.schema";
import { getLiveCourses } from "../endpoints/live-courses/list_GET.schema";
import { catalogueFeaturedQueryKey } from "../helpers/catalogueFeaturedShared";
import { HOMEPAGE_DATA_QUERY_KEY } from "../helpers/useHomepageData";
import { TESTS_QUERY_KEY } from "../helpers/useTestsQuery";
import { PUBLIC_COURSES_QUERY_KEY } from "../helpers/useStudentCoursesQuery";
import { SHOP_PRODUCTS_QUERY_KEY } from "../helpers/useShopQuery";
import { courseHubFilters, mockTestHubFilters, studyNotesHubFilters } from "../helpers/hubListingQueries";
import { PUBLIC_VIEW } from "../helpers/publicEdgeCache";

// Consoles and the test player never need the storefront, so nothing is preloaded there.
const SKIP_PATHS = /^\/(admin|teacher|portal|live-portal|mentorship|classroom|pay|payment)(\/|$)/;
const START_DELAY_MS = 2500;

let started = false;

/** The default view of the homepage and each catalogue hub, under the keys their pages read. */
const preloadHubs = (qc: QueryClient) => {
  const none = new URLSearchParams();
  const tests = mockTestHubFilters(none);
  const courses = courseHubFilters(none);
  const notes = studyNotesHubFilters(none);
  const bundles = { page: 1, limit: 9 };
  const liveTab = { limit: 60 };

  const jobs: Array<Promise<unknown>> = [
    qc.prefetchQuery({ queryKey: HOMEPAGE_DATA_QUERY_KEY, queryFn: () => getHomepageData() }),
    qc.prefetchQuery({
      queryKey: [...TESTS_QUERY_KEY, tests],
      queryFn: () => getTestsList({ ...tests, view: PUBLIC_VIEW }),
    }),
    qc.prefetchQuery({
      queryKey: [...PUBLIC_COURSES_QUERY_KEY, courses],
      queryFn: () => getCoursesList({ ...courses, view: PUBLIC_VIEW }),
    }),
    qc.prefetchQuery({
      queryKey: [...SHOP_PRODUCTS_QUERY_KEY, notes],
      queryFn: () => getShopProductsList({ ...notes, view: PUBLIC_VIEW }),
    }),
    qc.prefetchQuery({
      queryKey: ["public", "bundles", "list", bundles],
      queryFn: () => getBundlesList({ ...bundles, view: PUBLIC_VIEW }),
    }),
    qc.prefetchQuery({ queryKey: catalogueFeaturedQueryKey("tests"), queryFn: () => getCatalogueFeatured("tests") }),
    qc.prefetchQuery({ queryKey: catalogueFeaturedQueryKey("courses"), queryFn: () => getCatalogueFeatured("courses") }),
    qc.prefetchQuery({ queryKey: catalogueFeaturedQueryKey("notes"), queryFn: () => getCatalogueFeatured("notes") }),
    // CourseHubHeader's All / Live switch on /course; same key as useLiveCoursesQuery.
    qc.prefetchQuery({ queryKey: ["live-courses", "public", "list", liveTab], queryFn: () => getLiveCourses(liveTab) }),
  ];
  return Promise.allSettled(jobs);
};

/**
 * Once per visit, after the first page has settled, fills the query cache with the homepage and hub
 * default views from their CDN-cached endpoints, so moving to a hub inside the app shows its cards and
 * counts at once instead of waiting on a request. Queries already in the cache (from the page's own
 * server render) are left alone.
 */
export const HubPreloader = () => {
  const qc = useQueryClient();

  useEffect(() => {
    if (started || SKIP_PATHS.test(window.location.pathname)) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;

    let idleHandle: number | null = null;
    const run = () => {
      if (started) return;
      started = true;
      void preloadHubs(qc);
    };
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idleHandle = window.requestIdleCallback(run, { timeout: 4000 });
      } else {
        run();
      }
    }, START_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
      if (idleHandle !== null) window.cancelIdleCallback(idleHandle);
    };
  }, [qc]);

  return null;
};