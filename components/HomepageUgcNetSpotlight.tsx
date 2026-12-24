import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Languages,
  Layers,
  PenLine,
  PlayCircle,
  RotateCw,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { getTestsList, type TestListItem } from "../endpoints/tests/list_GET.schema";
import { PUBLIC_VIEW } from "../helpers/publicEdgeCache";
import { getShopProductsList, type ShopProductListItem } from "../endpoints/shop/list_GET.schema";
import { getCoursesList, type CourseListItem } from "../endpoints/courses/list_GET.schema";
import { getHomepageExamSpotlights } from "../endpoints/homepage/exam-spotlights_GET.schema";
import { spotlightQueryKey, spotlightCourseKey, spotlightCourseFilters, showsSpotlightCourse, type SpotlightExam } from "../helpers/homepageExamSpotlight";
import { getCoursesDetails } from "../endpoints/courses/details_GET.schema";
import { TESTS_QUERY_KEY } from "../helpers/useTestsQuery";
import { SHOP_PRODUCTS_QUERY_KEY } from "../helpers/useShopQuery";
import { PUBLIC_COURSE_DETAILS_QUERY_KEY } from "../helpers/useStudentCoursesQuery";
import {
  interleaveByTeacher,
  ugcNetNotesFilters,
  ugcNetTestsFilters,
} from "../helpers/ugcNetSpotlightQueries";
import { itemPriceProps, type ItemPriceProps } from "../helpers/homepageItemUtils";
import { coursePriceView } from "../helpers/courseCouponOffer";
import { Placeholder } from "../helpers/placeholderImages";
import { Avatar, AvatarFallback, AvatarImage } from "./Avatar";
import { VerifiedBadge } from "./VerifiedBadge";
import { TeacherBadge, TeacherBadgeAvatar } from "./TeacherBadge";
import { Skeleton } from "./Skeleton";
import styles from "./HomepageUgcNetSpotlight.module.css";
import { WinterSection } from "./WinterSection";

const MAX_PER_TYPE = 7;

const LEVEL_LABEL: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

// Some counts come back from SQL aggregates as strings, so coerce first.
const toCount = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const formatCount = (value: unknown) => toCount(value).toLocaleString("en-IN");

/** Rupees, with paise only when there are any (a coupon can leave ₹1,599.20). */
const formatRupees = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

function initials(name: string) {
  return name.replace(/^Dr\.?\s+/i, "").substring(0, 2).toUpperCase();
}

/* Resources: paid mock tests and study notes normalised into one card model. */

type ResourceMeta = { icon: LucideIcon; text: string };

type Resource = ItemPriceProps & {
  key: string;
  /** Shown only on the text cover, never over a thumbnail. */
  badge: string;
  icon: LucideIcon;
  title: string;
  link: string;
  teacherName: string;
  teacherSlug: string | null;
  teacherAvatarUrl: string | null;
  teacherIsVerified: boolean;
  thumbnailUrl: string | null;
  meta: ResourceMeta[];
};

function testResource(test: TestListItem): Resource {
  // tests/list sets totalTests to the series' papers that have questions.
  const tests = toCount(test.totalTests);
  const languages = test.languages?.length ? test.languages.join(", ") : test.language;
  const meta: ResourceMeta[] = [];
  if (tests) meta.push({ icon: Layers, text: `${formatCount(tests)} ${tests === 1 ? "Test" : "Tests"}` });
  if (languages) meta.push({ icon: Languages, text: languages });
  return {
    key: `test-${test.id}`,
    badge: "Mock test",
    icon: ClipboardCheck,
    title: test.title.trim(),
    link: `/mock-test/${test.slug}`,
    teacherName: test.teacherName,
    teacherSlug: test.teacherSlug ?? null,
    teacherAvatarUrl: test.teacherAvatarUrl,
    teacherIsVerified: test.teacherIsVerified,
    thumbnailUrl: test.thumbnailUrl,
    meta,
    ...itemPriceProps(test.price, test.discountPrice),
  };
}

/** Badge and icon for a study note's free-text category. */
function noteKind(category: string | null): { badge: string; icon: LucideIcon } {
  const value = category?.trim() ?? "";
  if (/study material/i.test(value)) return { badge: "Study material", icon: BookOpen };
  if (/note/i.test(value)) return { badge: "Notes", icon: PenLine };
  return { badge: "PDF", icon: FileText };
}

function noteResource(note: ShopProductListItem): Resource {
  const kind = noteKind(note.category);
  const category = note.category?.trim();
  const pages = toCount(note.pageCount);
  const files = toCount(note.fileCount);
  const meta: ResourceMeta[] = [];
  if (kind.badge === "PDF" && category) meta.push({ icon: BookOpen, text: category });
  if (pages) meta.push({ icon: FileText, text: `${formatCount(pages)} ${pages === 1 ? "page" : "pages"}` });
  if (files > 1) meta.push({ icon: Layers, text: `${files} files` });
  return {
    key: `note-${note.id}`,
    badge: kind.badge,
    icon: kind.icon,
    title: note.title.trim(),
    link: `/study-notes/${note.slug}`,
    teacherName: note.teacherName,
    teacherSlug: note.teacherSlug ?? null,
    teacherAvatarUrl: note.teacherAvatar,
    teacherIsVerified: note.teacherIsVerified,
    thumbnailUrl: note.thumbnailUrl,
    meta,
    ...itemPriceProps(note.price, note.discountPrice),
  };
}

/**
 * Verified teachers' items first, each group spread across its teachers, so
 * a popular unverified teacher cannot push verified ones out of the cut.
 */
function verifiedFirstByTeacher<T extends { teacherIsVerified: boolean }>(
  items: T[],
  teacherKey: (item: T) => string,
): T[] {
  return [
    ...interleaveByTeacher(items.filter((item) => item.teacherIsVerified), teacherKey),
    ...interleaveByTeacher(items.filter((item) => !item.teacherIsVerified), teacherKey),
  ];
}

/**
 * Alternates the two lists (test, note, test, ...), drops any repeat, then
 * moves verified teachers' items ahead of the rest, keeping the alternation
 * inside each group.
 */
function mixResources(tests: Resource[], notes: Resource[]): Resource[] {
  const seen = new Set<string>();
  const mixed: Resource[] = [];
  for (let i = 0; i < Math.max(tests.length, notes.length); i++) {
    for (const item of [tests[i], notes[i]]) {
      if (item && !seen.has(item.key)) {
        seen.add(item.key);
        mixed.push(item);
      }
    }
  }
  return [...mixed.filter((item) => item.teacherIsVerified), ...mixed.filter((item) => !item.teacherIsVerified)];
}

/** Configured exam panels reuse the original spotlight layout independently. */
export function HomepageExamSpotlights() {
  const query=useQuery({queryKey:spotlightQueryKey,queryFn:getHomepageExamSpotlights,staleTime:60_000});
  if (!query.data?.exams.length) return null;
  return <WinterSection variant="ugc"><div className={styles.spotlightStack}>{query.data.exams.map(exam=><HomepageExamSpotlight key={exam.examId} exam={exam}/>)}</div></WinterSection>;
}
function HomepageExamSpotlight({exam}:{exam:SpotlightExam}) {
  const {examId,examName}=exam;
  const showCourse = showsSpotlightCourse(exam);
  const courseQuery = useQuery({
    queryKey:spotlightCourseKey(examId),
    queryFn:()=>getCoursesList({...spotlightCourseFilters(examId),view:PUBLIC_VIEW}),
    staleTime:10*60*1000,
    enabled:showCourse
  });
  const testsFilters = ugcNetTestsFilters(examId);
  const testsQuery = useQuery({
    queryKey:[...TESTS_QUERY_KEY,testsFilters],
    queryFn:()=>getTestsList({...testsFilters,view:PUBLIC_VIEW}),
    staleTime:10*60*1000
  });
  const notesFilters = ugcNetNotesFilters(examId);
  const notesQuery = useQuery({
    queryKey:[...SHOP_PRODUCTS_QUERY_KEY,notesFilters],
    queryFn:()=>getShopProductsList({...notesFilters,view:PUBLIC_VIEW}),
    staleTime:10*60*1000
  });
  const featured = showCourse ? courseQuery.data?.courses[0] ?? null : null;

  const resources = useMemo(() => {
    const tests = verifiedFirstByTeacher(testsQuery.data?.tests ?? [], (t) => t.teacherSlug ?? t.teacherName)
      .map(testResource)
      .filter((item) => !item.isFree)
      .slice(0, MAX_PER_TYPE);
    const notes = verifiedFirstByTeacher(notesQuery.data?.products ?? [], (n) => n.teacherSlug)
      .map(noteResource)
      .filter((item) => !item.isFree)
      .slice(0, MAX_PER_TYPE);
    return mixResources(tests, notes);
  }, [testsQuery.data, notesQuery.data]);

  const resourcesLoading = testsQuery.isPending || notesQuery.isPending;
  const resourcesFailed = !resourcesLoading && resources.length === 0 && (testsQuery.isError || notesQuery.isError);
  const retryResources = () => {
    if (testsQuery.isError) void testsQuery.refetch();
    if (notesQuery.isError) void notesQuery.refetch();
  };
  const featuredLoading = showCourse && courseQuery.isPending;
  const featuredFailed = showCourse && courseQuery.isError;
  const featuredSettledEmpty = !featuredLoading && !featured && !featuredFailed;

  if (
    featuredSettledEmpty &&
    !resourcesLoading &&
    !resourcesFailed &&
    resources.length === 0
  ) {
    return null;
  }

  return (
    <section className={styles.section} aria-labelledby={`spotlight-${examId}-title`}>
      <div className={styles.block}>
        <span className={styles.blobMint} aria-hidden />
        <span className={styles.blobLavender} aria-hidden />

        <header className={styles.header}>
          <div className={styles.headerCopy}>
            <h2 id={`spotlight-${examId}-title`} className={styles.title}>
              {examName} <span className={styles.titleAccent}>Spotlight</span>
            </h2>
            <svg className={styles.titleUnderline} viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden>
              <path d="M2 6.5C20 2.5 38 8.5 58 5S98 2 118 5.5" />
            </svg>
            <p className={styles.subtitle}>Discover popular learning resources for {examName} preparation.</p>
          </div>
          <SpotlightIllustration />
        </header>

        {featuredLoading ? (
          <FeaturedCourseSkeleton />
        ) : featured ? (
          <FeaturedCourseCard course={featured} />
        ) : featuredFailed ? (
          <Message
            tone="error"
            message="We could not load the featured course."
            onRetry={() => courseQuery.refetch()}
          />
        ) : null}

        <ResourcesCarousel
          exam={exam}
          resources={resources}
          isLoading={resourcesLoading}
          isError={resourcesFailed}
          onRetry={retryResources}
        />
      </div>
    </section>
  );
}

function SpotlightIllustration() {
  return (
    <svg className={styles.illustration} viewBox="0 0 132 96" aria-hidden>
      <path className={styles.illoShadow} d="M18 86h96" />
      <rect className={styles.illoBookPeach} x="24" y="66" width="80" height="16" rx="4" />
      <path className={styles.illoPage} d="M98 70v8" />
      <rect className={styles.illoBookMint} x="30" y="52" width="70" height="14" rx="4" />
      <path className={styles.illoPage} d="M94 56v6" />
      <rect className={styles.illoBookLavender} x="20" y="38" width="76" height="14" rx="4" />
      <path className={styles.illoPage} d="M90 42v6" />
      <path className={styles.illoCap} d="M58 12 86 24 58 36 30 24Z" />
      <path className={styles.illoCapBase} d="M44 30v6c0 3 6.5 6 14 6s14-3 14-6v-6l-14 6Z" />
      <path className={styles.illoTassel} d="M86 24v12" />
      <circle className={styles.illoTasselEnd} cx="86" cy="38" r="2.5" />
      <path
        className={styles.illoSparkle}
        d="M112 10c.6 4 1.6 5 5.6 5.6-4 .6-5 1.6-5.6 5.6-.6-4-1.6-5-5.6-5.6 4-.6 5-1.6 5.6-5.6Z"
      />
      <path
        className={styles.illoSparkleSmall}
        d="M14 22c.4 2.6 1 3.2 3.6 3.6-2.6.4-3.2 1-3.6 3.6-.4-2.6-1-3.2-3.6-3.6 2.6-.4 3.2-1 3.6-3.6Z"
      />
      <circle className={styles.illoDot} cx="118" cy="56" r="3" />
      <path className={styles.illoSquiggle} d="M104 34c3-3 6 3 9 0s6 3 9 0" />
    </svg>
  );
}

/* Featured course: teacher, title, then language / level / lessons pills, with
   an e-commerce style price breakdown on the right. Lessons and pricing come
   from the course page's own details query (same key, so the cache is
   shared), falling back to the profile's list values until it loads. The
   price is coursePriceView over the server's couponOffer: the teacher's best
   public coupon, which checkout applies by itself, so its code is shown as
   already applied rather than as something to type. */

function FeaturedCourseCard({ course }: { course: CourseListItem }) {
  const detailsQuery = useQuery({
    queryKey: PUBLIC_COURSE_DETAILS_QUERY_KEY(course.slug),
    queryFn: () => getCoursesDetails({ slug: course.slug }),
    staleTime: 10 * 60 * 1000,
  });
  const details = detailsQuery.data;
  const lessons = details ? details.sections.reduce((sum, section) => sum + section.lessons.length, 0) : 0;

  const listPrice = toCount(details ? details.price : course.price);
  const priceView = coursePriceView(
    listPrice,
    details ? details.discountPrice : course.discountPrice,
    details ? details.couponOffer : course.couponOffer ?? null
  );
  const isFree = priceView.isFree;
  const coupon = priceView.offer;
  const finalPrice = priceView.finalPrice;
  const savings = Math.round((listPrice - finalPrice) * 100) / 100;
  const hasSaving = !isFree && savings > 0;
  const savingsPercent = hasSaving ? Math.round((savings / listPrice) * 100) : 0;

  const languages = course.languages?.length ? course.languages.join(", ") : course.language;
  const level = course.level ? LEVEL_LABEL[course.level] : null;

  return (
    <Link to={`/course/${course.slug}`} className={styles.featured}>
      <div className={styles.featuredThumb}>
        <img
          src={course.thumbnailImageUrl ?? Placeholder.COURSE}
          alt=""
          loading="lazy"
          decoding="async"
          className={styles.featuredImage}
        />
      </div>

      <div className={styles.featuredInfo}>
        <span className={styles.teacher}>
          <TeacherBadgeAvatar slug={course.teacherSlug}>
            <Avatar className={styles.featuredAvatar}>
              {course.teacherAvatarUrl && <AvatarImage src={course.teacherAvatarUrl} alt="" />}
              <AvatarFallback>{initials(course.teacherName)}</AvatarFallback>
            </Avatar>
          </TeacherBadgeAvatar>
          <span className={styles.teacherIdentity}>
            <span className={styles.identityLine}>
              <span className={styles.featuredTeacherName}>{course.teacherName}</span>
              <VerifiedBadge isVerified={course.teacherIsVerified} size="sm" />
            </span>
            <TeacherBadge onAvatar slug={course.teacherSlug} />
          </span>
        </span>
        <h3 className={styles.featuredTitle}>{course.title}</h3>
        <div className={styles.featuredPills}>
          {languages && (
            <span className={styles.metaPill} data-tone="blue">
              <Languages size={13} aria-hidden />
              {languages}
            </span>
          )}
          {level && (
            <span className={styles.metaPill} data-tone="lavender">
              <BarChart3 size={13} aria-hidden />
              {level}
            </span>
          )}
          {lessons > 0 && (
            <span className={styles.metaPill} data-tone="mint">
              <PlayCircle size={13} aria-hidden />
              {formatCount(lessons)} {lessons === 1 ? "Lesson" : "Lessons"}
            </span>
          )}
        </div>
      </div>

      <div className={styles.priceBox}>
        <span className={styles.priceRow}>
          <span className={isFree ? styles.featuredPriceFree : styles.featuredPrice}>
            {hasSaving && <span className={styles.visuallyHidden}>Now </span>}
            {isFree ? "Free" : formatRupees(finalPrice)}
          </span>
          {hasSaving && <span className={styles.discountBadge}>{savingsPercent}% OFF</span>}
        </span>
        {hasSaving && (
          <s className={styles.listPrice}>
            <span className={styles.visuallyHidden}>Original price </span>
            {formatRupees(listPrice)}
          </s>
        )}
        {coupon && (
          <span className={styles.couponLine}>
            <Tag size={13} aria-hidden className={styles.couponIcon} />
            <span>
              Offer <span className={styles.couponCode}>{coupon.code}</span> applied automatically
            </span>
          </span>
        )}
      </div>
    </Link>
  );
}

function FeaturedCourseSkeleton() {
  return (
    <div className={styles.featured} aria-hidden>
      <div className={styles.featuredThumb}>
        <Skeleton className={styles.skeletonFill} />
      </div>
      <div className={styles.featuredInfo}>
        <Skeleton className={styles.skeletonLineShort} />
        <Skeleton className={styles.skeletonTitle} />
        <Skeleton className={styles.skeletonLineShort} />
      </div>
      <div className={styles.priceBox}>
        <Skeleton className={styles.skeletonPrice} />
      </div>
    </div>
  );
}

/* Resources carousel */

function ResourcesCarousel({
  exam,
  resources,
  isLoading,
  isError,
  onRetry,
}: {
  exam: SpotlightExam;
  resources: Resource[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateArrows = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    setCanPrev(track.scrollLeft > 4);
    setCanNext(track.scrollLeft + track.clientWidth < track.scrollWidth - 4);
  }, []);

  const showTrack = isLoading || (!isError && resources.length > 0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateArrows();
    const observer = new ResizeObserver(updateArrows);
    observer.observe(track);
    return () => observer.disconnect();
  }, [updateArrows, resources.length, isLoading, showTrack]);

  const scrollByCards = (direction: 1 | -1) => {
    const track = trackRef.current;
    const card = track?.querySelector("li");
    if (!track || !card) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const step = card.getBoundingClientRect().width + gap;
    const visible = Math.max(1, Math.floor((track.clientWidth + gap) / step));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * step * visible, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <section className={styles.resources} aria-labelledby={`spotlight-${exam.examId}-resources-title`}>
      <div className={styles.resourcesHead}>
        <div className={styles.resourcesHeading}>
          <h3 id={`spotlight-${exam.examId}-resources-title`} className={styles.resourcesTitle}>
            {exam.examName} Resources
          </h3>
          <p className={styles.resourcesCaption}>
            Explore mock tests, notes and study materials from educators teaching {exam.examName}.
          </p>
        </div>

        <div className={styles.resourcesControls}>
          {showTrack && (canPrev || canNext) && (
            <div className={styles.arrows}>
              <button
                type="button"
                className={styles.arrow}
                onClick={() => scrollByCards(-1)}
                disabled={!canPrev}
                aria-label="Previous resources"
                aria-controls={`spotlight-${exam.examId}-track`}
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <button
                type="button"
                className={styles.arrow}
                onClick={() => scrollByCards(1)}
                disabled={!canNext}
                aria-label="Next resources"
                aria-controls={`spotlight-${exam.examId}-track`}
              >
                <ChevronRight size={20} aria-hidden />
              </button>
            </div>
          )}
          <Link to={`/exams/${exam.examSlug}`} className={styles.viewAll} aria-label={`View all ${exam.examName} resources`}>
            View all
            <ArrowRight size={15} aria-hidden className={styles.viewAllArrow} />
          </Link>
        </div>
      </div>

      {showTrack ? (
        <ul
          id={`spotlight-${exam.examId}-track`}
          ref={trackRef}
          className={styles.track}
          onScroll={updateArrows}
          aria-label={`${exam.examName} resources`}
          aria-busy={isLoading || undefined}
        >
          {isLoading
            ? Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className={styles.item} aria-hidden>
                  <ResourceCardSkeleton withMedia={i % 2 === 0} />
                </li>
              ))
            : resources.map((resource) => (
                <li key={resource.key} className={styles.item}>
                  <ResourceCard resource={resource} />
                </li>
              ))}
        </ul>
      ) : isError ? (
        <Message tone="error" message={`We could not load ${exam.examName} resources right now.`} onRetry={onRetry} />
      ) : (
        <Message
          tone="empty"
          message={`No ${exam.examName} mock tests or notes yet. New resources land here as teachers publish them.`}
        />
      )}
    </section>
  );
}

/**
 * One card for either type. With a thumbnail it shows the image on its own and
 * the title below; without one (or if the image fails) the top becomes a pastel panel with the type icon, badge and title, which
 * stretches so the card matches its neighbours' height.
 */
function ResourceCard({ resource }: { resource: Resource }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!resource.thumbnailUrl && !imageFailed;
  const Icon = resource.icon;

  return (
    <Link to={resource.link} className={styles.card}>
      {showImage ? (
        <>
          <span className={styles.media}>
            <img
              src={resource.thumbnailUrl!}
              alt=""
              loading="lazy"
              decoding="async"
              className={styles.mediaImage}
              onError={() => setImageFailed(true)}
            />
          </span>
          <span className={styles.cardTitle}>{resource.title}</span>
        </>
      ) : (
        <span className={styles.cover}>
          <span className={styles.coverTop}>
            <span className={styles.coverIcon} aria-hidden>
              <Icon size={18} strokeWidth={2} />
            </span>
            <span className={styles.badge}>{resource.badge}</span>
          </span>
          <span className={styles.coverTitle}>{resource.title}</span>
          <svg className={styles.coverDoodle} viewBox="0 0 40 16" aria-hidden>
            <path d="M2 10c4-6 8 6 12 0s8 6 12 0 8 6 12 0" />
          </svg>
        </span>
      )}

      <span className={styles.cardBody}>
        <span className={styles.teacher}>
          <TeacherBadgeAvatar slug={resource.teacherSlug}>
            <Avatar className={styles.avatar}>
              {resource.teacherAvatarUrl && <AvatarImage src={resource.teacherAvatarUrl} alt="" />}
              <AvatarFallback>{initials(resource.teacherName)}</AvatarFallback>
            </Avatar>
          </TeacherBadgeAvatar>
          <span className={styles.teacherIdentity}>
            <span className={styles.identityLine}>
              <span className={styles.teacherName}>{resource.teacherName}</span>
              <VerifiedBadge isVerified={resource.teacherIsVerified} size="sm" />
            </span>
            <TeacherBadge onAvatar slug={resource.teacherSlug} />
          </span>
        </span>

        {resource.meta.length > 0 && (
          <span className={styles.cardMeta}>
            {resource.meta.map(({ icon: MetaIcon, text }) => (
              <span key={text} className={styles.metaItem}>
                <MetaIcon size={13} aria-hidden className={styles.metaIcon} />
                <span className={styles.metaText}>{text}</span>
              </span>
            ))}
          </span>
        )}

        <span className={styles.cardFooter}>
          <span className={styles.priceGroup}>
            {resource.originalPriceLabel && <s className={styles.originalPrice}>{resource.originalPriceLabel}</s>}
            <span className={resource.isFree ? styles.cardPriceFree : styles.cardPrice}>{resource.priceLabel}</span>
          </span>
          <span className={styles.cardArrow} aria-hidden>
            <ArrowRight size={15} />
          </span>
        </span>
      </span>
    </Link>
  );
}

function ResourceCardSkeleton({ withMedia }: { withMedia: boolean }) {
  return (
    <div className={styles.card} aria-hidden>
      {withMedia ? <Skeleton className={styles.skeletonMedia} /> : <Skeleton className={styles.skeletonCover} />}
      <span className={styles.cardBody}>
        {withMedia && <Skeleton className={styles.skeletonLine} />}
        <Skeleton className={styles.skeletonLineShort} />
        <Skeleton className={styles.skeletonFooter} />
      </span>
    </div>
  );
}

function Message({
  tone,
  message,
  onRetry,
}: {
  tone: "empty" | "error";
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className={styles.message} data-tone={tone} role={tone === "error" ? "alert" : undefined}>
      <span className={styles.messageIcon} aria-hidden>
        {tone === "error" ? <AlertCircle size={18} /> : <PenLine size={18} />}
      </span>
      <p className={styles.messageText}>{message}</p>
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          <RotateCw size={14} aria-hidden />
          Try again
        </button>
      )}
    </div>
  );
}
