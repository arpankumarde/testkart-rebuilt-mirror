import React from "react";
import superjson from "superjson";
import { renderToString } from "react-dom/server";
import { Helmet } from "react-helmet";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./useAuth";
import { TooltipProvider } from "../components/Tooltip";
import { courseHubFilters, mockTestHubFilters, studyNotesHubFilters } from "./hubListingQueries";
import { quizCatalogueFilters } from "./currentAffairsMockTests";
import MockTestPage from "../pages/mock-test";
import CoursePage from "../pages/course";
import StudyNotesPage from "../pages/study-notes";
import LiveTestsPage from "../pages/mock-test.live";
import LiveCoursesPage from "../pages/course.live";

// Two real first-page items per hub, taken from the live API on 06-12-2026 (descriptions shortened).
const TESTS = superjson.deserialize<any>({"json": {"tests": [{"id": 5502, "slug": "ugc-net-december-2026-iee2otct", "title": "UGC NET Paper 1 Test Series | December 2026", "description": "<p>UGC NET Paper 1 Test Series | December 2026</p>", "subject": "[]", "price": 500, "discountPrice": 199, "totalQuestions": 700, "thumbnailUrl": "https://cdn.testkart.in/test-thumbnails/d6672f30-0456-4631-8ded-ea1764db65e9.jpeg", "introVideoUrl": null, "totalTests": 14, "freeTestsCount": 0, "creatorName": "Neelam Varfa", "studentsEnrolled": 59, "rating": 4.63, "reviewsCount": 24, "examName": "UGC NET", "language": "English", "languages": ["English"], "views": 702, "teacherName": "Neelam Varfa", "teacherIsVerified": true, "teacherAvatarUrl": "https://cdn.testkart.in/avatars/teacher/8fe6b647-5b60-467e-aa27-b5153827a4ed.jpeg", "teacherTagline": "Tagline", "teacherYearsOfExperience": null, "teacherSlug": "neelam-varfa", "examSlug": "ugc-net", "durationMinutes": "900", "actualQuestionCount": "700", "isEnrolled": false}, {"id": 5285, "slug": "supreme-court-junior-court-assistant-mock-test-series-bhfyyz78", "title": "Supreme Court Junior Court Assistant Mock Test Series", "description": "<p>Supreme Court Junior Court Assistant Mock Test Series</p>", "subject": "[]", "price": 8, "discountPrice": null, "totalQuestions": 500, "thumbnailUrl": "https://cdn.testkart.in/test-thumbnails/2ed7acf1-18f0-4fb5-a3d8-42aed27ab43b.jpg", "introVideoUrl": null, "totalTests": 10, "freeTestsCount": 0, "creatorName": "The Fun Squad", "studentsEnrolled": 62, "rating": 4.5, "reviewsCount": 2, "examName": "Supreme Court Junior Court Assistant", "language": "English", "languages": ["English"], "views": 535, "teacherName": "The Fun Squad", "teacherIsVerified": false, "teacherAvatarUrl": "https://lh3.googleusercontent.com/a/ACg8ocLUI5qwtgHhVVjHi8Llh4DZsZR7tNCMGlybVcsyxtqSMeXzrw=s96-c", "teacherTagline": null, "teacherYearsOfExperience": null, "teacherSlug": "the-fun-squad", "examSlug": "supreme-court-junior-court-assistant", "durationMinutes": "600", "actualQuestionCount": "500", "isEnrolled": false}], "pagination": {"page": 1, "limit": 2, "totalCount": 1156, "totalPages": 578}}} as any);
const COURSES = superjson.deserialize<any>({"json": {"courses": [{"id": 1365, "slug": "nsts-exam-prep-course-for-grades-8-10", "title": "NSTS Exam Prep Course for Grades 8-10", "description": "<p>NSTS Exam Prep Course for Grades 8-10</p>", "thumbnailUrl": null, "thumbnailImageUrl": "https://cdn.testkart.in/course/1365/847d807c-8496-4688-ae3b-1943e9df5a18.png", "introVideoUrl": null, "price": 2999, "discountPrice": 2499, "level": "intermediate", "language": "English", "languages": ["English"], "status": "published", "publishedAt": "2026-11-13T09:27:15.214Z", "views": 92, "examId": null, "examName": null, "teacherName": "Dipak Sir", "teacherIsVerified": true, "teacherAvatarUrl": "https://cdn.testkart.in/avatars/teacher/5a9072df-b74d-4036-a142-a197a2567c48.jpg", "teacherTagline": "Tagline", "teacherYearsOfExperience": null, "teacherSlugCol": "vidnyan-katta", "enrollmentCount": 3, "avgRating": null, "ratingsCount": 0, "couponOffer": null, "teacherSlug": "vidnyan-katta"}, {"id": 1371, "slug": "physical-chemistry-complete-animated-course-neet-jee-main", "title": "Physical Chemistry: Complete Animated Course (NEET & JEE Main)", "description": "<p>Physical Chemistry: Complete Animated Course (NEET & JEE Main)</p>", "thumbnailUrl": null, "thumbnailImageUrl": "https://cdn.testkart.in/course/1371/c4aca80e-6314-4378-a2dd-28d47515ad84.jpg", "introVideoUrl": null, "price": 1499, "discountPrice": 999, "level": "intermediate", "language": "English", "languages": ["English"], "status": "published", "publishedAt": "2026-11-15T14:50:51.888Z", "views": 1545, "examId": 45, "examName": "NEET UG", "teacherName": "Sarkar Erfan Uhana", "teacherIsVerified": true, "teacherAvatarUrl": "https://cdn.testkart.in/avatars/teacher/667be60f-fc44-4749-86cb-0cb68d996301.png", "teacherTagline": "", "teacherYearsOfExperience": null, "teacherSlugCol": "euhanaexplains", "enrollmentCount": 2, "avgRating": null, "ratingsCount": 0, "couponOffer": null, "teacherSlug": "euhanaexplains"}], "pagination": {"page": 1, "limit": 2, "totalCount": 71, "totalPages": 36}}, "meta": {"values": {"courses.0.publishedAt": ["Date"], "courses.1.publishedAt": ["Date"]}, "v": 1}} as any);
const NOTES = superjson.deserialize<any>({"json": {"products": [{"id": 7719, "title": "Navodaya Exam JNVST Class 6 Model Question Paper PDF", "slug": "navodaya-exam-jnvst-class-6-model-question-paper-pdf", "price": 999, "discountPrice": 99, "thumbnailUrl": null, "category": "Practice Papers", "publishedAt": "2026-11-14T16:15:27.828Z", "pageCount": 266, "rating": 4.5, "ratingsCount": 2, "examName": "Navodaya Vidyalaya Samiti", "totalPurchases": 153, "views": 6645, "teacherName": "Sunil Sharma", "teacherAvatar": "https://lh3.googleusercontent.com/a/ACg8ocIVGggtPAUKFo7BzJmKaPVfxlt04tLNmhrzETpCho_S1otOZcWn=s96-c", "teacherIsVerified": true, "teacherSlug": "sunil-sharma", "teacherTagline": null, "teacherYearsOfExperience": null, "fileCount": 20}, {"id": 8656, "title": "Rajasthan CET (Graduate Level) Complete Notes (All 10 Subjects) + 200 High-Level MCQs (Hindi Medium)", "slug": "rajasthan-cet-graduate-level-complete-notes-all-10-subjects-200-high-level-mcqs-hindi-medium", "price": 29, "discountPrice": null, "thumbnailUrl": null, "category": "Notes", "publishedAt": "2026-12-03T06:58:39.473Z", "pageCount": 317, "rating": null, "ratingsCount": 0, "examName": "Rajasthan CET Graduates", "totalPurchases": 6, "views": 119, "teacherName": "Jr Dabhi", "teacherAvatar": "https://cdn.testkart.in/avatars/teacher/3aa26fce-2b39-4598-a7bf-c24eaac87281.jpg", "teacherIsVerified": false, "teacherSlug": "jrdabhi", "teacherTagline": "", "teacherYearsOfExperience": null, "fileCount": 1}], "page": 1, "limit": 2, "totalCount": 6237, "totalPages": 3119}, "meta": {"values": {"products.0.publishedAt": ["Date"], "products.1.publishedAt": ["Date"]}, "v": 1}} as any);
const LIVE_TESTS = superjson.deserialize<any>({"json": {"tests": [{"id": 218, "title": "UP PGT Physical Education 2011 Previous Year Paper Live Test", "description": "<p>UP PGT Physical Education 2011 Previous Year Paper Live Test</p>", "price": 0, "discountPrice": null, "startTime": "2026-10-18T12:30:00.000Z", "endTime": "2026-12-31T18:29:00.000Z", "registrationDeadline": null, "maxSeats": 500, "enrolledCount": 53, "thumbnailUrl": "https://cdn.testkart.in/thumbnails/live-tests/fe210d52-574d-4157-8011-85fd72414059.jpg", "introVideoUrl": null, "hasPrizes": false, "totalPrizePool": 0, "firstPrize": 0, "secondPrize": 0, "thirdPrize": 0, "mockTestId": 4597, "viewCount": 796, "examName": "UP PGT", "slug": "up-pgt-physical-education-2011-previous-year-paper-live-test", "teacherName": "Physical Education Study Hub", "teacherIsVerified": false, "durationMinutes": 120, "language": "English", "examSlug": "up-pgt", "actualQuestionCount": "125", "subjects": "Physical Education", "status": "live", "isEnrolled": false, "hasAttempted": false}, {"id": 221, "title": "UP PGT Physical Education Previous Year Paper 2013 Live Test", "description": "<p>UP PGT Physical Education Previous Year Paper 2013 Live Test</p>", "price": 5, "discountPrice": null, "startTime": "2026-10-30T06:30:00.000Z", "endTime": "2026-12-31T18:29:00.000Z", "registrationDeadline": null, "maxSeats": 500, "enrolledCount": 1, "thumbnailUrl": "https://cdn.testkart.in/thumbnails/live-tests/7bf78904-0581-4a0c-81f2-0c86e5df343a.jpeg", "introVideoUrl": null, "hasPrizes": false, "totalPrizePool": 0, "firstPrize": 0, "secondPrize": 0, "thirdPrize": 0, "mockTestId": 4605, "viewCount": 101, "examName": "UP PGT", "slug": "up-pgt-physical-education-previous-year-paper-2013-live-test", "teacherName": "Physical Education Study Hub", "teacherIsVerified": false, "durationMinutes": 120, "language": "English", "examSlug": "up-pgt", "actualQuestionCount": "125", "subjects": "Physical Education", "status": "live", "isEnrolled": false, "hasAttempted": false}], "total": 22, "page": 1, "limit": 2}, "meta": {"values": {"tests.0.startTime": ["Date"], "tests.0.endTime": ["Date"], "tests.1.startTime": ["Date"], "tests.1.endTime": ["Date"]}, "v": 1}} as any);
const LIVE_COURSES = superjson.deserialize<any>({"json": {"courses": []}} as any);

// Renders a hub the way the server does: a query cache seeded under the prefetch's key, no effects.
const serverRender = (path: string, seed: (qc: QueryClient) => void, Page: React.ComponentType) => {
  spyOn(globalThis, "fetch").and.returnValue(new Promise(() => {}));
  (Helmet as unknown as { canUseDOM: boolean }).canUseDOM = false;
  const qc = new QueryClient({ defaultOptions: { queries: { refetchOnMount: false, staleTime: 30 * 60 * 1000 } } });
  seed(qc);
  const html = renderToString(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <TooltipProvider>
            <Page />
          </TooltipProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  Helmet.renderStatic();
  return html;
};

const params = (path: string) => new URL(`https://testkart.in${path}`).searchParams;

describe("listing hubs render their items in server HTML", () => {
  it("/mock-test", () => {
    const html = serverRender(
      "/mock-test",
      (qc) => {
        qc.setQueryData(["tests", "list", mockTestHubFilters(params("/mock-test"))], TESTS);
        // A cached quiz must never leak into the general catalogue or structured data.
        qc.setQueryData(["current-affairs", "list", quizCatalogueFilters(1, true, "")], { rows: [{id: 9, title: "Hidden daily quiz", slug: "hidden-daily-quiz", quizQuestionCount: 10}], total: 1, totalPages: 1 });
      },
      MockTestPage
    );
    for (const t of TESTS.tests) expect(html).toContain(`href="/mock-test/${t.slug}"`);
    expect(html).not.toContain("Hidden daily quiz");
  });

  it("/mock-test?sort=newest uses the sorted key", () => {
    const html = serverRender(
      "/mock-test?sort=newest",
      (qc) => {
        qc.setQueryData(["tests", "list", mockTestHubFilters(params("/mock-test?sort=newest"))], TESTS);
        // Normal sorting does not depend on a quiz query.
      },
      MockTestPage
    );
    expect(html).toContain(`href="/mock-test/${TESTS.tests[0].slug}"`);
  });

  it("/course", () => {
    const html = serverRender(
      "/course",
      (qc) => qc.setQueryData(["public", "courses", courseHubFilters(params("/course"))], COURSES),
      CoursePage
    );
    for (const c of COURSES.courses) expect(html).toContain(`href="/course/${c.slug}"`);
  });

  it("/study-notes and ?page=2", () => {
    for (const path of ["/study-notes", "/study-notes?page=2"]) {
      const html = serverRender(
        path,
        (qc) => qc.setQueryData(["shop", "products", studyNotesHubFilters(params(path))], NOTES),
        StudyNotesPage
      );
      for (const p of NOTES.products) expect(html).toContain(`/study-notes/${p.slug}"`);
    }
  });

  // Open live courses -> cards shown on /course -> View All shown.
  const LIVE_SECTION_CASES: [number, number, boolean][] = [
    [0, 0, false],
    [1, 1, false],
    [2, 2, false],
    [3, 3, true],
    [4, 4, true],
    [5, 4, true],
    [9, 4, true],
  ];
  const liveCourse = (n: number) => ({
    id: `live-${n}`,
    slug: `live-${n}`,
    title: n === 1 ? "UGC NET Live Batch" : `Live Batch ${n}`,
    thumbnailUrl: null,
    examId: null,
    examName: null,
    languages: ["English"],
    level: "beginner",
    price: 999,
    originalPrice: null,
    seatLimit: 50,
    enrolledCount: 0,
    registrationDeadline: null,
    startsOn: new Date("2027-01-07T11:30:00.000Z"),
    endsOn: null,
    status: "published",
    classCount: 10,
    teacher: { id: 1, name: "Teacher", slug: "teacher", avatarUrl: null },
  });
  const renderCourseHub = (path: string, live: number) =>
    serverRender(
      path,
      (qc) => {
        qc.setQueryData(["public", "courses", courseHubFilters(params(path))], COURSES);
        qc.setQueryData(["live-courses", "public", "list", { limit: 60 }], {
          courses: Array.from({ length: live }, (_, i) => liveCourse(i + 1)),
        });
      },
      CoursePage
    );
  const liveCards = (html: string) => (html.match(/href="\/live-courses\//g) ?? []).length;

  for (const [open, shown, viewAll] of LIVE_SECTION_CASES) {
    it(`/course with ${open} open live courses shows ${shown}, View All ${viewAll ? "visible" : "hidden"}`, () => {
      const html = renderCourseHub("/course", open);
      expect(liveCards(html)).toBe(shown);
      expect(html.includes("View all live courses")).toBe(viewAll);
      expect(html.includes("Recorded Courses</h2>")).toBe(open > 0);
      if (open > 0) {
        expect(html.indexOf('href="/live-courses/')).toBeLessThan(html.indexOf(`href="/course/${COURSES.courses[0].slug}"`));
      }
    });
  }

  it("/course?search= narrows the live courses too", () => {
    expect(liveCards(renderCourseHub("/course?search=ugc", 5))).toBe(1);
    expect(liveCards(renderCourseHub("/course?search=zzz", 5))).toBe(0);
  });

  it("/mock-test/live", () => {
    const filters = { page: 1, status: undefined, searchQuery: undefined, limit: 12 };
    const html = serverRender("/mock-test/live", (qc) => qc.setQueryData(["liveTests", filters], LIVE_TESTS), LiveTestsPage);
    for (const t of LIVE_TESTS.tests) expect(html).toContain(t.title);
  });

  it("/course/live with no open courses shows the empty state, not skeletons", () => {
    const html = serverRender(
      "/course/live",
      (qc) => qc.setQueryData(["live-courses", "public", "list", { limit: 60 }], LIVE_COURSES),
      LiveCoursesPage
    );
    expect(html).toContain("No live courses open right now");
  });

  it("control: an unseeded hub renders skeletons, not items", () => {
    const html = serverRender("/mock-test", () => {}, MockTestPage);
    expect(html).not.toContain(`href="/mock-test/${TESTS.tests[0].slug}"`);
  });
});
