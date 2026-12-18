import React from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, BookOpen, GraduationCap, Package, ArrowRight } from "lucide-react";
import { useTestsQuery } from "../helpers/useTestsQuery";
import { useShopProductsQuery } from "../helpers/useShopQuery";
import { usePublicCoursesQuery } from "../helpers/useStudentCoursesQuery";
import { useBundlesQuery } from "../helpers/useBundlesQuery";
import { TeacherProductCard } from "./HomepageContentSection";
import { PublicBundleCard } from "./PublicBundleCard";
import { ExpertResourceCard } from "./ExpertResourceCard";
import { Placeholder } from "../helpers/placeholderImages";
import { formatItemPrice, itemPriceProps } from "../helpers/homepageItemUtils";
import { studyNoteFacts } from "../helpers/studyNoteFacts";
import styles from "./ExamProductsSection.module.css";

// Two full rows of each preview grid: 3 columns for most blocks, 4 for study
// notes. Keep in sync with pages/exams.$examSlug.prefetch.ts so the SSR query
// keys match.
const PREVIEW_LIMIT = 6;
const NOTES_PREVIEW_LIMIT = 8;

// The section's loading state, also shown by the exam hub while the exam
// itself loads inside the exam shell, so the two read as one skeleton.
export const ExamProductsSectionSkeleton: React.FC = () => (
  <section className={styles.section}>
    <div className={styles.skeletonGrid}>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className={styles.skeletonBlock} />
      ))}
    </div>
  </section>
);

interface ExamProductsSectionProps {
  examId: number;
  examSlug: string;
  examName: string;
}

// Mixed "popular products" preview shown on the exam hub page — a small
// slice (courses, mock tests, study notes, bundles) each tagged to this
// exam, with a "View all" link to the dedicated full listing page for that
// type. Per the hide-if-empty rule: any block with zero items is omitted,
// and the whole section disappears if every block is empty (so an exam with
// no products yet shows nothing here, and no dedicated sub-page URL is ever
// linked to from this page either).
export const ExamProductsSection: React.FC<ExamProductsSectionProps> = ({
  examId,
  examSlug,
  examName,
}) => {
  const testsQuery = useTestsQuery({
    examId: String(examId),
    limit: String(PREVIEW_LIMIT),
    sortBy: "popular",
  });
  const shopQuery = useShopProductsQuery({
    examId,
    limit: NOTES_PREVIEW_LIMIT,
    page: 1,
    sort: "popular",
  });
  const coursesQuery = usePublicCoursesQuery({
    examId: String(examId),
    limit: String(PREVIEW_LIMIT),
    sortBy: "popular",
  });
  const bundlesQuery = useBundlesQuery({
    examId,
    limit: PREVIEW_LIMIT,
    sort: "popular",
  });

  const isInitialLoading =
    testsQuery.isLoading || shopQuery.isLoading || coursesQuery.isLoading || bundlesQuery.isLoading;

  if (isInitialLoading) {
    return <ExamProductsSectionSkeleton />;
  }

  const tests = testsQuery.data?.tests ?? [];
  const products = shopQuery.data?.products ?? [];
  const courses = coursesQuery.data?.courses ?? [];
  const bundles = bundlesQuery.data?.bundles ?? [];

  const blocks = [
    {
      key: "courses",
      title: "Courses",
      icon: <GraduationCap size={18} />,
      count: courses.length,
      viewAllUrl: `/exams/${examSlug}/courses`,
      content: (
        <div className={styles.cardsGrid}>
          {courses.map((course) => (
            <TeacherProductCard
              key={course.id}
              link={`/course/${course.slug}`}
              teacherName={course.teacherName}
              teacherAvatarUrl={course.teacherAvatarUrl}
              teacherTagline={course.teacherTagline}
              teacherYearsOfExperience={course.teacherYearsOfExperience}
              teacherSlug={course.teacherSlug}
              teacherIsVerified={course.teacherIsVerified}
              productTitle={course.title}
              {...itemPriceProps(course.price, course.discountPrice, course.couponOffer ?? null)}
              thumbnailUrl={course.thumbnailImageUrl || course.thumbnailUrl}
              placeholderUrl={Placeholder.COURSE}
            />
          ))}
        </div>
      ),
    },
    {
      key: "mock-tests",
      title: "Mock Tests",
      icon: <ClipboardCheck size={18} />,
      count: tests.length,
      viewAllUrl: `/exams/${examSlug}/mock-tests`,
      content: (
        <div className={styles.cardsGrid}>
          {tests.map((test) => (
            <TeacherProductCard
              key={test.id}
              link={`/mock-test/${test.slug}`}
              teacherName={test.teacherName}
              teacherAvatarUrl={test.teacherAvatarUrl}
              teacherTagline={test.teacherTagline}
              teacherYearsOfExperience={test.teacherYearsOfExperience}
              teacherSlug={test.teacherSlug}
              teacherIsVerified={test.teacherIsVerified}
              productTitle={test.title}
              examName={test.examName}
              {...itemPriceProps(test.price, test.discountPrice)}
              thumbnailUrl={test.thumbnailUrl}
              placeholderUrl={Placeholder.TEST}
            />
          ))}
        </div>
      ),
    },
    {
      key: "study-notes",
      title: "Study Notes",
      icon: <BookOpen size={18} />,
      count: products.length,
      viewAllUrl: `/exams/${examSlug}/study-notes`,
      content: (
        <div className={styles.notesGrid}>
          {products.map((product) => (
            <ExpertResourceCard
              key={product.id}
              to={`/study-notes/${product.slug}`}
              kind="notes"
              title={product.title.trim()}
              thumbnailUrl={product.thumbnailUrl}
              rating={product.rating}
              ratingsCount={product.ratingsCount}
              facts={studyNoteFacts(product)}
              educator={{
                name: product.teacherName,
          slug: product.teacherSlug,
                avatarUrl: product.teacherAvatar,
                isVerified: product.teacherIsVerified,
              }}
              price={itemPriceProps(product.price, product.discountPrice)}
            />
          ))}
        </div>
      ),
    },
    {
      key: "bundles",
      title: "Bundles",
      icon: <Package size={18} />,
      count: bundles.length,
      viewAllUrl: `/exams/${examSlug}/bundles`,
      content: (
        <div className={styles.cardsGrid}>
          {bundles.map((bundle) => (
            <PublicBundleCard key={bundle.id} bundle={bundle} />
          ))}
        </div>
      ),
    },
  ];

  const visibleBlocks = blocks.filter((block) => block.count > 0);

  if (visibleBlocks.length === 0) {
    return null;
  }

  return (
    <section className={styles.section} aria-labelledby="exam-study-material">
      <div className={styles.sectionHead}>
        <h2 id="exam-study-material" className={styles.sectionTitle}>
          {examName} Study Material
        </h2>
        <p className={styles.sectionSubtitle}>
          Popular courses, mock tests, notes and bundles for {examName}, from Testkart educators.
        </p>
      </div>
      {visibleBlocks.map((block) => (
        <div key={block.key} className={styles.block} data-block={block.key}>
          <div className={styles.blockHeader}>
            <h3 className={styles.blockTitle}>
              <span className={styles.blockIcon} aria-hidden="true">
                <span className={styles.blockBlob} />
                {block.icon}
              </span>
              <span className={styles.blockTitleText}>{block.title}</span>
            </h3>
            <Link to={block.viewAllUrl} className={styles.viewAllLink} aria-label={`View all ${examName} ${block.title.toLowerCase()}`}>
              View all
              <ArrowRight size={14} />
            </Link>
          </div>
          {block.content}
        </div>
      ))}
    </section>
  );
};
