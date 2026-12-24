import { TeacherBadge } from "./TeacherBadge";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock,
  GraduationCap,
  Languages,
  Layers,
  Lightbulb,
  MapPin,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Timer,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { FaFacebook, FaInstagram, FaLinkedin, FaTelegram, FaXTwitter, FaYoutube } from "react-icons/fa6";
import { normalizeSocialUrl, SocialPlatform } from "../helpers/socialProfileUrl";
import type { OutputType } from "../endpoints/teachers/profile_GET.schema";
import type { AwardCertificate } from "../helpers/teacherProfileTypes";
import { computeTeacherProfileStats, formatStatCount } from "../helpers/teacherProfileStats";
import { getOrganizationProfilePath } from "../helpers/organizationRoutes";
import { bundlePriceProps, itemPriceProps, type ItemPriceProps } from "../helpers/homepageItemUtils";
import { formatCalendarMonthYear } from "../helpers/calendarDate";
import { liveTestPath } from "../helpers/liveTestRoutes";
import { EXPERT_PROFILE_SHARE_CAMPAIGN } from "../helpers/shareLinks";
import { MAX_FEATURED_RESOURCES, featuredKey } from "../helpers/teacherFeaturedShared";
import { ExpertResourceCard, type ExpertResourceFact } from "./ExpertResourceCard";
import { ShareAssetDialog } from "./ShareAssetDialog";
import { VerifiedBadge } from "./VerifiedBadge";
import { TeacherCtaBanner } from "./TeacherCtaBanner";
import { FollowTeacherButton } from "./FollowTeacherButton";
import { TeacherPostsSection } from "./TeacherPostsSection";
import { TeacherLiveTeachingCard } from "./TeacherLiveTeachingCard";
import { useMentorshipTeacherOfferingsQuery } from "../helpers/useMentorship";
import { liveBookingPath } from "../helpers/liveBookingRoutes";
import styles from "./ExpertProfileView.module.css";
import { ExpertStudentReviews } from "./ExpertStudentReviews";

type CatalogueFilter = "courses" | "tests" | "live" | "products" | "bundles";
type ActiveFilter = "all" | CatalogueFilter;

interface ExpertProfileViewProps {
  data: OutputType;
  /**
   * "preview" is the same page rendered inside the teacher's own dashboard,
   * so it leaves out the follow action and the follower count.
   */
  variant?: "page" | "preview";
  /** The teacher's own website, which the share dialog links to in the preview. */
  websiteUrl?: string;
  /** Opens the catalogue on that category, for ?tab= links. */
  initialFilter?: CatalogueFilter | null;
  className?: string;
}

const GROUP_LABELS: Record<CatalogueFilter, string> = {
  courses: "Courses",
  tests: "Mock Tests",
  live: "Live Tests",
  products: "Study Notes",
  bundles: "Bundles",
};

const TAG_TONES = ["toneLavender", "toneMint", "tonePowder", "toneButter"] as const;

// There are no separate profile fields for teaching approach or education, so
// the About section sorts what the teacher already wrote. After the opening
// paragraph, a bio paragraph about how they teach goes under Teaching approach.
// An award that reads as a degree, exam qualification or certificate goes under
// Education & qualifications, and the rest stay in Awards. Nothing is invented.
const APPROACH_PATTERN =
  /\b(approach|method(?:ology)?|classes|sessions|lectures|students?|practi[cs]e|revision|concepts?|step[- ]by[- ]step)\b/i;
// Matched on the title only. Bare exam names ("UGC NET") are left out on
// purpose: they turn up in channel names and lesson counts as often as in
// qualifications, so a qualifier word or a degree has to be present.
const QUALIFICATION_PATTERN =
  /\b(b\.?\s?(?:a|sc|ed|tech|com|e)|m\.?\s?(?:a|sc|ed|tech|com|phil)|mba|ph\.?\s?d|degree|bachelor'?s?|master'?s?|doctorate|universit(?:y|ies)|graduat\w*|post[- ]?graduat\w*|diploma|certifi\w*|qualified|qualifying|cleared|jrf)\b/i;

const splitBio = (bio: string | null | undefined) => {
  const paragraphs = (bio ?? "")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const intro: string[] = [];
  const approach: string[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (index > 0 && APPROACH_PATTERN.test(paragraph)) approach.push(paragraph);
    else intro.push(paragraph);
  });
  return { intro, approach };
};

const splitAwards = (awards: AwardCertificate[]) => {
  const education: AwardCertificate[] = [];
  const achievements: AwardCertificate[] = [];
  awards.forEach((award) => {
    if (QUALIFICATION_PATTERN.test(award.title)) education.push(award);
    else achievements.push(award);
  });
  return { education, achievements };
};

const BIO_BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/**
 * A bio paragraph as written, except that lines typed as "- item" become a
 * real list, with any lead-in lines kept as a paragraph above it.
 */
const BioParagraph = ({ text }: { text: string }) => {
  const lines = text.split("\n");
  const firstBullet = lines.findIndex((line) => BIO_BULLET.test(line));
  const bullets = firstBullet === -1 ? [] : lines.slice(firstBullet);
  if (bullets.length < 2 || !bullets.every((line) => BIO_BULLET.test(line) || !line.trim())) return <p>{text}</p>;
  const lead = lines.slice(0, firstBullet).join("\n").trim();
  return (
    <>
      {lead && <p>{lead}</p>}
      <ul>
        {bullets
          .filter((line) => line.trim())
          .map((line, i) => (
            <li key={i}>{line.replace(BIO_BULLET, "")}</li>
          ))}
      </ul>
    </>
  );
};

/** The bio's opening text as one line of prose, list markers dropped. */
const plainExcerpt = (text: string) =>
  text
    .split("\n")
    .map((line) => line.replace(BIO_BULLET, "").trim())
    .filter(Boolean)
    .join(" ");

const formatLiveStatus = (status: string) => {
  const text = status.replace(/_/g, " ").trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : null;
};

const percentOff = (listPrice: number, paidPrice: number | null | undefined) =>
  paidPrice != null && listPrice > 0 && paidPrice < listPrice
    ? Math.round(((listPrice - paidPrice) / listPrice) * 100)
    : 0;

/** Adds the "N% OFF" chip from a plain discount when the price has none yet. */
const withOffer = (props: ItemPriceProps, listPrice: number, paidPrice: number | null | undefined): ItemPriceProps => {
  if (props.offerLabel || props.isFree) return props;
  const off = percentOff(listPrice, paidPrice);
  return off > 0 ? { ...props, offerLabel: `${off}% OFF` } : props;
};

const textOrNull = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

const isRealExam = (name: string | null | undefined): name is string =>
  !!name && name.trim().length > 0 && name !== "Unspecified";

const facts = (...items: (ExpertResourceFact | null | false | "")[]) => items.filter(Boolean) as ExpertResourceFact[];

const formatJoined = (value: Date | string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "MMMM yyyy");
};

const formatStart = (value: Date | string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "d MMM, h:mm a");
};

/* Long names (often an academy or brand) step the banner heading down so it
   keeps to two lines instead of pushing the banner tall. */
const nameLength = (name: string): "medium" | "long" | undefined => {
  const length = name.trim().length;
  if (length > 32) return "long";
  if (length > 22) return "medium";
  return undefined;
};

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "T";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
};

const smoothScroll = (node: HTMLElement | null) => {
  if (!node) return;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  node.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};

/** Reads the resolved column count of a grid whose columns come from a container query. */
const useGridColumns = (fallback: number) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [columns, setColumns] = useState(fallback);
  useEffect(() => {
    const grid = ref.current;
    if (!grid || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const count = window.getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (count > 0) setColumns(count);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  return [ref, columns] as const;
};

export const ExpertProfileView: React.FC<ExpertProfileViewProps> = ({
  data,
  variant = "page",
  websiteUrl,
  initialFilter = null,
  className,
}) => {
  const { teacher, courses, tests, liveTests, products } = data;
  const bundles = data.bundles ?? [];
  const organization = data.organization ?? null;
  const stats = useMemo(() => computeTeacherProfileStats(data), [data]);
  const displayName = teacher.displayName.trim();

  const tabsRef = useRef<HTMLDivElement | null>(null);
  const aboutRef = useRef<HTMLElement | null>(null);
  const reviewRef=useRef<HTMLElement|null>(null);
  const showReviews=!!data.reviewHighlights?.items.length;
  const [gridRef, columns] = useGridColumns(4);
  const [shareOpen, setShareOpen] = useState(false);
  const liveOfferingsQuery = useMentorshipTeacherOfferingsQuery(variant === "page" ? teacher.id : null);
  const offersOneToOne = variant === "page" && !!liveOfferingsQuery.data?.enabled;

  // A teacher's email, phone and personal website are not shown on the public
  // page; the website stays in their profile data and the admin panel. The
  // social links they chose to share are the only outbound routes offered here.

  // Enrolment, page and file counts are real data but are left off these
  // cards on purpose. Each fact below is shown only when it has a value.
  const courseCards = courses.map((course) => (
    <ExpertResourceCard
      key={`course-${course.id}`}
      kind="course"
      to={`/course/${course.slug}`}
      title={course.title}
      rating={course.avgRating}
      ratingsCount={course.ratingsCount}
      facts={facts(
        isRealExam(course.examName) && { key: "exam", Icon: GraduationCap, text: course.examName.trim() },
        textOrNull(course.language) && { key: "lang", Icon: Languages, text: textOrNull(course.language)! }
      )}
      price={
        course.couponOffer
          ? itemPriceProps(course.price, course.discountPrice, course.couponOffer)
          : withOffer(itemPriceProps(course.price, course.discountPrice, null), course.price, course.discountPrice)
      }
      thumbnailUrl={course.thumbnailImageUrl}
    />
  ));

  const testCards = tests.map((test) => {
    const total = Number(test.totalTests ?? 0);
    const free = Number(test.freeTestsCount ?? 0);
    return (
      <ExpertResourceCard
        key={`test-${test.id}`}
        kind="test"
        to={`/mock-test/${test.slug}`}
        title={test.title}
        rating={test.rating}
        ratingsCount={Number(test.reviewsCount ?? 0)}
        facts={facts(
          total > 0 && {
            key: "count",
            Icon: ClipboardList,
            text: `${total} ${total === 1 ? "test" : "tests"}${free > 0 ? ` · ${free} free` : ""}`,
          },
          textOrNull(test.language) && { key: "lang", Icon: Languages, text: textOrNull(test.language)! },
          isRealExam(test.examName) && { key: "exam", Icon: GraduationCap, text: test.examName.trim() }
        )}
        price={withOffer(itemPriceProps(test.price, test.discountPrice), test.price, test.discountPrice)}
        thumbnailUrl={test.thumbnailUrl}
      />
    );
  });

  const liveCards = liveTests.map((liveTest) => {
    const status = formatLiveStatus(liveTest.status);
    const start = formatStart(liveTest.startTime);
    const paper = [
      liveTest.durationMinutes > 0 ? `${liveTest.durationMinutes} min` : null,
      liveTest.actualQuestionCount > 0 ? `${liveTest.actualQuestionCount} questions` : null,
    ].filter(Boolean);
    return (
      <ExpertResourceCard
        key={`live-${liveTest.id}`}
        kind="live"
        to={liveTestPath(liveTest.slug)}
        title={liveTest.title}
        isLiveNow={liveTest.status === "live"}
        facts={facts(
          (status || start) && {
            key: "when",
            Icon: CalendarClock,
            text: [status, start].filter(Boolean).join(" · "),
          },
          paper.length > 0 && { key: "paper", Icon: Timer, text: paper.join(" · ") }
        )}
        price={withOffer(itemPriceProps(liveTest.price, liveTest.discountPrice), liveTest.price, liveTest.discountPrice)}
        thumbnailUrl={liveTest.thumbnailUrl}
      />
    );
  });

  const productCards = products.map((product) => (
    <ExpertResourceCard
      key={`product-${product.id}`}
      kind="notes"
      to={`/study-notes/${product.slug}`}
      title={product.title}
      thumbnailUrl={product.thumbnailUrl}
      rating={product.rating}
      ratingsCount={product.ratingsCount}
      facts={facts(
        textOrNull(product.language) && { key: "lang", Icon: Languages, text: textOrNull(product.language)! },
        isRealExam(product.examName) && { key: "exam", Icon: GraduationCap, text: product.examName.trim() }
      )}
      price={withOffer(itemPriceProps(product.price, product.discountPrice), product.price, product.discountPrice)}
    />
  ));

  const bundleCards = bundles.map((bundle) => {
    const save = percentOff(bundle.originalPrice, bundle.price);
    const priceProps = bundlePriceProps(bundle.price, bundle.originalPrice);
    return (
      <ExpertResourceCard
        key={`bundle-${bundle.id}`}
        kind="bundle"
        to={`/bundles/${bundle.slug}`}
        title={bundle.title}
        facts={facts(
          bundle.itemCount > 0 && {
            key: "items",
            Icon: Layers,
            text: `${bundle.itemCount} ${bundle.itemCount === 1 ? "item" : "items"} together`,
          }
        )}
        price={save > 0 && !priceProps.isFree ? { ...priceProps, offerLabel: `${save}% OFF` } : priceProps}
        thumbnailUrl={bundle.thumbnailUrl}
      />
    );
  });

  // Fixed order; an empty category is left out rather than shown empty.
  const groups = (
    [
      { key: "courses", cards: courseCards },
      { key: "tests", cards: testCards },
      { key: "live", cards: liveCards },
      { key: "products", cards: productCards },
      { key: "bundles", cards: bundleCards },
    ] as { key: CatalogueFilter; cards: React.ReactNode[] }[]
  ).filter((group) => group.cards.length > 0);

  const hasResources = groups.length > 0;

  // The teacher's own picks for Overview (Edit profile, Featured on your page),
  // in their order. Picks no longer on the page are skipped.
  const cardByKey = new Map<string, React.ReactNode>();
  courses.forEach((item, i) => cardByKey.set(featuredKey("course", item.id), courseCards[i]));
  tests.forEach((item, i) => cardByKey.set(featuredKey("test", item.id), testCards[i]));
  liveTests.forEach((item, i) => cardByKey.set(featuredKey("live", item.id), liveCards[i]));
  products.forEach((item, i) => cardByKey.set(featuredKey("product", item.id), productCards[i]));
  bundles.forEach((item, i) => cardByKey.set(featuredKey("bundle", item.id), bundleCards[i]));
  const pickedCards = (data.featured ?? [])
    .map((ref) => cardByKey.get(featuredKey(ref.kind, ref.id)))
    .filter((card): card is React.ReactNode => card !== undefined)
    .slice(0, MAX_FEATURED_RESOURCES);
  const isHandPicked = pickedCards.length > 0;

  const [activeFilter, setActiveFilter] = useState<ActiveFilter>(() =>
    initialFilter && groups.some((group) => group.key === initialFilter) ? initialFilter : "all"
  );

  useEffect(() => {
    if (initialFilter) tabsRef.current?.scrollIntoView({ block: "start" });
    // Only on first load - a ?tab= link opens on its category once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Overview shows the teacher's picks when there are any. Otherwise it takes
  // the categories in turns, one card each, for two grid rows. A single
  // category, or a selected one, shows every card.
  const featuredCount = (columns === 1 ? 2 : columns) * 2;
  let shownCards: React.ReactNode[];
  if (activeFilter !== "all") {
    shownCards = groups.find((group) => group.key === activeFilter)?.cards ?? [];
  } else if (isHandPicked) {
    shownCards = pickedCards;
  } else if (groups.length <= 1) {
    shownCards = groups[0]?.cards ?? [];
  } else {
    shownCards = [];
    for (let i = 0; shownCards.length < featuredCount; i++) {
      const round = groups.filter((group) => i < group.cards.length).map((group) => group.cards[i]);
      if (round.length === 0) break;
      shownCards.push(...round);
    }
    shownCards = shownCards.slice(0, featuredCount);
  }

  const selectFilter = (filter: ActiveFilter) => {
    setActiveFilter(filter);
    const tabs = tabsRef.current;
    if (tabs && tabs.getBoundingClientRect().top < 0) smoothScroll(tabs);
  };

  // Only platforms with a usable link get an icon: placeholders like "no" or
  // "NA" and plain names are dropped, scheme-less links get https://.
  const SOCIAL_PLATFORMS: { key: SocialPlatform; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
    { key: "youtube", label: "YouTube", Icon: FaYoutube },
    { key: "instagram", label: "Instagram", Icon: FaInstagram },
    { key: "linkedin", label: "LinkedIn", Icon: FaLinkedin },
    { key: "twitter", label: "X", Icon: FaXTwitter },
    { key: "telegram", label: "Telegram", Icon: FaTelegram },
    { key: "facebook", label: "Facebook", Icon: FaFacebook },
  ];
  const socialLinks = SOCIAL_PLATFORMS.flatMap(({ key, label, Icon }) => {
    const href = normalizeSocialUrl(key, teacher.socialLinks?.[key]);
    return href ? [{ key, href, label, Icon }] : [];
  });

  const joined = formatJoined(teacher.joinedAt);
  const languages = teacher.languages?.filter(Boolean) ?? [];
  const orgName = organization?.name ?? teacher.academyName ?? null;
  const followerCount = data.followerCount ?? 0;
  const years = stats.yearsTeaching !== null && stats.yearsTeaching > 0 ? stats.yearsTeaching : null;

  // A one or two word display name is a person, so headings can use the first
  // name. A titled name keeps the title with the surname ("Dr. Goyal").
  // Anything longer is usually an academy ("Deep's Physics Classes"), where
  // dropping the rest reads as a typo - those keep the full name.
  const nameParts = displayName.split(/\s+/);
  const hasTitle = /^(dr|prof|mr|mrs|ms|er)\.?$/i.test(nameParts[0] ?? "");
  const shortName =
    hasTitle && nameParts.length >= 2 && nameParts.length <= 3
      ? `${nameParts[0]} ${nameParts[nameParts.length - 1]}`
      : nameParts.length <= 2 && nameParts[0].length >= 3
        ? nameParts[0]
        : displayName;

  const expertise = Array.from(
    new Set(
      [
        ...(teacher.expertiseAreas ?? []).map((area) => (typeof area === "string" ? area : area.examName)),
        ...stats.exams,
      ]
        .filter((name): name is string => typeof name === "string" && name.trim().length > 0 && name !== "Unspecified")
        .map((name) => name.trim())
    )
  ).slice(0, 16);
  const primaryExam = expertise[0] ?? null;

  // Profile-level figures, each shown only when it has real data behind it: no
  // zeros, no placeholder rating, no filler metric. The rating needs actual
  // reviews (stats only averages items that have them). Resources counts every
  // published course, test series, live test, study note and bundle.
  const resourceCount = courses.length + tests.length + liveTests.length + products.length + bundles.length;
  type HeadlineStat = {
    key: string;
    Icon: typeof Users;
    value: string;
    label: string;
    term: string;
    rating?: boolean;
  };
  const headlineStats = [
    stats.rating !== null &&
      stats.reviews > 0 && {
        key: "rating",
        Icon: Star,
        value: stats.rating.toFixed(1),
        label: `${formatStatCount(stats.reviews)} ${stats.reviews === 1 ? "review" : "reviews"}`,
        term: "Average rating out of 5",
        rating: true,
      },
    variant === "page" &&
      followerCount > 0 && {
        key: "followers",
        Icon: Users,
        value: formatStatCount(followerCount),
        label: followerCount === 1 ? "Follower" : "Followers",
        term: "Followers",
      },
    resourceCount > 0 && {
      key: "resources",
      Icon: BookOpen,
      value: formatStatCount(resourceCount),
      label: resourceCount === 1 ? "Resource" : "Resources",
      term: "Published resources",
    },
  ].filter(Boolean) as HeadlineStat[];

  const { intro, approach } = splitBio(teacher.bio);
  const { education, achievements } = splitAwards(teacher.awardsCertificates ?? []);
  const workExperiences = teacher.workExperiences ?? [];

  // The banner's facts row: where they teach, their first short
  // qualification and their teaching years, each from their own profile.
  const firstQualification = education
    .map((item) => item.title.trim())
    .find((title) => title.length > 0 && title.length <= 48);
  const heroMeta = [
    orgName && {
      key: "org",
      Icon: Building2,
      value: organization ? (
        <Link to={getOrganizationProfilePath(organization.orgType, organization.slug)} className={styles.orgLink}>
          {organization.name}
        </Link>
      ) : (
        orgName
      ),
    },
    firstQualification && { key: "qualification", Icon: GraduationCap, value: firstQualification },
    years && { key: "years", Icon: Briefcase, value: `${years}+ ${years === 1 ? "year" : "years"} teaching` },
  ].filter(Boolean) as { key: string; Icon: typeof MapPin; value: React.ReactNode }[];

  const offeredLabels = groups.map((group) => GROUP_LABELS[group.key]);

  // The sidebar card: a short excerpt of the bio, then the facts a student
  // checks first, qualifications leading.
  const sidebarRows = [
    ...education.slice(0, 2).map((item, i) => ({
      key: `edu-${i}`,
      Icon: GraduationCap,
      value: item.title as React.ReactNode,
      note: item.description ?? null,
    })),
    years && {
      key: "experience",
      Icon: Briefcase,
      value: `${years}+ ${years === 1 ? "year" : "years"} teaching experience`,
    },
    orgName && {
      key: "org",
      Icon: Building2,
      value: organization ? (
        <Link to={getOrganizationProfilePath(organization.orgType, organization.slug)} className={styles.detailLink}>
          {organization.name}
        </Link>
      ) : (
        orgName
      ),
    },
    languages.length > 0 && { key: "languages", Icon: Languages, value: `Teaches in ${languages.join(", ")}` },
    teacher.location && { key: "location", Icon: MapPin, value: teacher.location },
    teacher.responseTime && { key: "response", Icon: Clock, value: `Responds ${teacher.responseTime}` },
    joined && { key: "joined", Icon: CalendarDays, value: `On Testkart since ${joined}` },
  ].filter(Boolean) as { key: string; Icon: typeof MapPin; value: React.ReactNode; note?: string | null }[];

  const excerpt = intro.length > 0 ? plainExcerpt(intro[0]) : textOrNull(teacher.tagline);
  const hasExperience = workExperiences.length > 0 || education.length > 0 || achievements.length > 0;
  const hasAbout = intro.length > 0 || approach.length > 0 || expertise.length > 0 || hasExperience;
  const hasSidebar = !!excerpt || sidebarRows.length > 0 || socialLinks.length > 0;

  const activeTitle =
    activeFilter === "all"
      ? groups.length === 1 && !isHandPicked
        ? `${GROUP_LABELS[groups[0].key]} by ${shortName}`
        : "Featured resources"
      : `${GROUP_LABELS[activeFilter]} by ${shortName}`;
  const activeSubtitle =
    activeFilter === "all" && isHandPicked
      ? `Hand-picked by ${shortName}.`
      : activeFilter === "all" && groups.length > 1
      ? `A mix of ${offeredLabels.join(", ").toLowerCase().replace(/, ([^,]*)$/, " and $1")}${
          primaryExam ? ` for ${primaryExam}` : ""
        }.`
      : null;
  const moreGroups =
    activeFilter === "all" && (groups.length > 1 || isHandPicked)
      ? groups.filter((group) => group.cards.some((card) => !shownCards.includes(card)))
      : [];

  const emptyCatalogue = (
    <section className={styles.catalogueSection} id="resources" aria-labelledby="expert-resources-title">
      <div className={styles.catalogueHead}>
        <h2 id="expert-resources-title" className={styles.sectionTitle}>
          Learn with {shortName}
        </h2>
      </div>
      <div className={styles.emptyPanel}>
        <ShoppingBag size={22} aria-hidden="true" className={styles.emptyIcon} />
        <h3 className={styles.emptyTitle}>Nothing published here yet</h3>
        <p className={styles.emptyText}>
          {shortName} is still building this catalogue. Follow to hear when new material goes live.
        </p>
      </div>
    </section>
  );

  return (
    <div className={`${styles.root} ${variant === "preview" ? styles.preview : ""} ${className || ""}`}>
      <section className={styles.hero}>
        <div className={styles.profileCard}>
          <div className={styles.banner}>
            <div className={styles.bannerPhoto}>
              {teacher.avatarUrl ? (
                <img src={teacher.avatarUrl} alt={displayName} />
              ) : (
                <span className={styles.photoFallback} aria-hidden="true">
                  {initialsOf(displayName)}
                </span>
              )}
            </div>

            <div className={styles.bannerText}>
              {data.badgeLevel && (
                <div className={styles.profileLabels}>
                  <TeacherBadge profile level={data.badgeLevel} />
                </div>
              )}
              {/* Inline, not flex: the tick follows the last word wherever it wraps. */}
              <h1 className={styles.name} data-length={nameLength(displayName)}>
                {displayName}
                <VerifiedBadge isVerified={!!teacher.isVerified} size="md" className={styles.nameBadge} />
              </h1>
              {teacher.tagline && <p className={styles.tagline}>{teacher.tagline}</p>}
              {heroMeta.length > 0 && (
                <ul className={styles.heroMeta}>
                  {heroMeta.map(({ key, Icon, value }) => (
                    <li key={key}>
                      <Icon size={15} aria-hidden="true" />
                      <span>{value}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {offeredLabels.length >= 2 && (
              <div className={styles.bannerNote} aria-hidden="true">
                <ul>
                  {offeredLabels.slice(0, 4).map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
                <svg className={styles.swoosh} viewBox="0 0 120 18" fill="none">
                  <path d="M3 13C32 5 74 2 117 7" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
                </svg>
              </div>
            )}
          </div>

          <div className={styles.strip}>
            {headlineStats.length === 0 && (
              <p className={styles.newTutor}>
                <span className={styles.statIcon} aria-hidden="true">
                  <Sparkles size={20} />
                </span>
                <span className={styles.newTutorTitle}>New tutor</span>
              </p>
            )}
            {headlineStats.length > 0 && (
              <dl className={styles.stats}>
                {headlineStats.map(({ key, Icon, value, label, term, rating }) => (
                  <div key={key} className={styles.stat}>
                    <dt className={styles.srOnly}>{term}</dt>
                    <dd className={styles.statBody}>
                      <span className={styles.statIcon} aria-hidden="true">
                        <Icon size={20} className={rating ? styles.statStar : undefined} />
                      </span>
                      <span className={styles.statText}>
                        <span className={styles.statValue}>{value}</span>
                        <span className={styles.statLabel}>{label}</span>
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <div className={styles.actions}>
              {teacher.slug && (
                <button type="button" className={styles.outlineButton} onClick={() => setShareOpen(true)}>
                  <Share2 size={16} aria-hidden="true" />
                  Share
                </button>
              )}
              {offersOneToOne && (
                <Link to={liveBookingPath({ slug: teacher.slug ?? null })} className={styles.outlineButton}>
                  {liveOfferingsQuery.data?.trialState === "done" || liveOfferingsQuery.data?.activePackageId
                    ? "Book 1:1 classes"
                    : "Book trial session"}
                </Link>
              )}
              {variant === "page" && teacher.slug && (
                <FollowTeacherButton
                  teacherId={teacher.id}
                  teacherSlug={teacher.slug}
                  isFollowing={!!data.isFollowing}
                  className={styles.followButton}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {(groups.length > 1 || hasAbout || showReviews) && (
        <div className={styles.tabsWrap} ref={tabsRef}>
          <div className={styles.tabs} role="group" aria-label="Profile sections">
            <button
              type="button"
              className={`${styles.tab} ${activeFilter === "all" ? styles.tabActive : ""}`}
              aria-pressed={activeFilter === "all"}
              onClick={() => selectFilter("all")}
            >
              Overview
            </button>
            {groups.length > 1 &&
              groups.map(({ key }) => (
                <button
                  key={key}
                  type="button"
                  className={`${styles.tab} ${activeFilter === key ? styles.tabActive : ""}`}
                  aria-pressed={activeFilter === key}
                  onClick={() => selectFilter(key)}
                >
                  {GROUP_LABELS[key]}
                </button>
              ))}
            {showReviews && <button type="button" className={styles.tab} onClick={()=>smoothScroll(reviewRef.current)}>Reviews</button>}
            {hasAbout && (
              <button type="button" className={styles.tab} onClick={() => smoothScroll(aboutRef.current)}>
                About
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`${styles.layout} ${hasSidebar ? "" : styles.layoutSolo}`}>
        {hasSidebar && (
          <aside className={styles.sidebar} aria-labelledby="expert-about-card">
            <div className={styles.aboutCard}>
              <h2 id="expert-about-card" className={styles.cardTitle}>
                About the educator
              </h2>
              {excerpt && <p className={styles.excerpt}>{excerpt}</p>}
              {hasAbout && (
                <button type="button" className={styles.readMore} onClick={() => smoothScroll(aboutRef.current)}>
                  Read full profile
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}

              {sidebarRows.length > 0 && (
                <ul className={styles.factList}>
                  {sidebarRows.map(({ key, Icon, value, note }) => (
                    <li key={key} className={styles.factRow}>
                      <span className={styles.factIcon} aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <span className={styles.factBody}>
                        <span className={styles.factValue}>{value}</span>
                        {note && <span className={styles.factNote}>{note}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {socialLinks.length > 0 && (
                <div className={styles.links}>
                  {socialLinks.map(({ key, href, label, Icon }) => (
                    <a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${displayName} on ${label}`}
                      title={label}
                      className={styles.socialLink}
                    >
                      <Icon size={15} />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {hasResources ? (
          <section className={styles.catalogueSection} id="resources" aria-labelledby="expert-resources-title">
            <div className={styles.catalogueHead}>
              <h2 id="expert-resources-title" className={styles.sectionTitle}>
                {activeTitle}
              </h2>
              {activeSubtitle && <p className={styles.sectionSub}>{activeSubtitle}</p>}
            </div>

            <div className={styles.catalogue}>
              <div className={styles.grid} ref={gridRef}>
                {shownCards}
              </div>
              {moreGroups.length > 0 && (
                <div className={styles.moreRow}>
                  {moreGroups.map(({ key }) => (
                    <button key={key} type="button" className={styles.moreButton} onClick={() => selectFilter(key)}>
                      All {GROUP_LABELS[key].toLowerCase()}
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : variant === "page" ? (
          // Nothing published: live teaching takes the catalogue's place, and
          // the empty note shows only if there is no live teaching either.
          <TeacherLiveTeachingCard
            teacherId={teacher.id}
            teacherSlug={teacher.slug ?? null}
            teacherName={shortName}
            className={styles.catalogueSection}
            titleClassName={styles.sectionTitle}
            fallback={emptyCatalogue}
          />
        ) : (
          emptyCatalogue
        )}
      </div>

      {showReviews && data.reviewHighlights && (
        <section ref={reviewRef} id="reviews" className={styles.section} aria-labelledby="expert-review-heading">
          <h2 id="expert-review-heading" className={styles.sectionTitle}>Student reviews</h2>
          <ExpertStudentReviews key={teacher.id} teacherId={teacher.id} initial={data.reviewHighlights}/>
        </section>
      )}

      {/* Renders only for teachers who switched on 1:1 sessions or have an open group class. */}
      {variant === "page" && hasResources && (
        <TeacherLiveTeachingCard
          teacherId={teacher.id}
          teacherSlug={teacher.slug ?? null}
          teacherName={shortName}
          className={styles.section}
          titleClassName={styles.sectionTitle}
        />
      )}

      {hasAbout && (
        <section className={styles.section} ref={aboutRef} id="about">
          <h2 className={`${styles.sectionTitle} ${styles.aboutTitle}`}>About {shortName}</h2>

          <div className={styles.aboutMain}>
            {intro.length > 0 && (
              <div className={styles.aboutBlock}>
                <h3 className={styles.blockTitle}>
                  <span className={`${styles.blockIcon} ${styles.toneMint}`} aria-hidden="true">
                    <UserRound size={15} />
                  </span>
                  Professional introduction
                </h3>
                <div className={`${styles.prose} ${styles.introProse}`}>
                  {intro.map((paragraph, i) => (
                    <BioParagraph key={i} text={paragraph} />
                  ))}
                </div>
              </div>
            )}

            {approach.length > 0 && (
              <div className={styles.aboutBlock}>
                <h3 className={styles.blockTitle}>
                  <span className={`${styles.blockIcon} ${styles.toneButter}`} aria-hidden="true">
                    <Lightbulb size={15} />
                  </span>
                  Teaching approach
                </h3>
                <div className={`${styles.prose} ${styles.approachPanel}`}>
                  {approach.map((paragraph, i) => (
                    <BioParagraph key={i} text={paragraph} />
                  ))}
                </div>
              </div>
            )}

            {expertise.length > 0 && (
              <div className={styles.aboutBlock}>
                <h3 className={styles.blockTitle}>
                  <span className={`${styles.blockIcon} ${styles.toneLavender}`} aria-hidden="true">
                    <BookOpen size={15} />
                  </span>
                  Subjects & exams
                </h3>
                <ul className={styles.tags}>
                  {expertise.map((name, i) => (
                    <li key={name} className={`${styles.tag} ${styles[TAG_TONES[i % TAG_TONES.length]]}`}>
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {hasExperience && (
              <div className={styles.aboutBlock}>
                <h3 className={styles.blockTitle}>
                  <span className={`${styles.blockIcon} ${styles.tonePowder}`} aria-hidden="true">
                    <Award size={15} />
                  </span>
                  Experience & achievements
                </h3>

                {workExperiences.length > 0 && (
                  <div className={styles.subBlock}>
                    <h4 className={styles.subTitle}>Work</h4>
                    <ol className={styles.timeline}>
                      {workExperiences.map((entry) => (
                        <li
                          key={entry.id}
                          className={`${styles.timelineItem} ${entry.isCurrent ? styles.timelineCurrent : ""}`}
                        >
                          <span className={styles.timelineDot} aria-hidden="true" />
                          <p className={styles.timelineDate}>
                            {formatCalendarMonthYear(entry.startDate)} -{" "}
                            {entry.isCurrent ? "Present" : formatCalendarMonthYear(entry.endDate)}
                          </p>
                          <p className={styles.timelineRole}>{entry.position}</p>
                          <p className={styles.timelineOrg}>
                            {entry.companyName}
                            {entry.location ? <span className={styles.timelineLocation}> · {entry.location}</span> : null}
                          </p>
                          {entry.description && <p className={styles.timelineDesc}>{entry.description}</p>}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {education.length > 0 && (
                  <div className={styles.subBlock}>
                    <h4 className={styles.subTitle}>Education & qualifications</h4>
                    <ul className={styles.rowList}>
                      {education.map((item, index) => (
                        <li key={`${item.title}-${index}`} className={styles.row}>
                          <span className={`${styles.rowIcon} ${styles.toneMint}`} aria-hidden="true">
                            <GraduationCap size={15} />
                          </span>
                          <div>
                            <p className={styles.rowTitle}>{item.title}</p>
                            {item.description && <p className={styles.rowDesc}>{item.description}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {achievements.length > 0 && (
                  <div className={styles.subBlock}>
                    <h4 className={styles.subTitle}>Achievements</h4>
                    <ul className={`${styles.rowList} ${styles.rowListColumns}`}>
                      {achievements.map((award, index) => (
                        <li key={`${award.title}-${index}`} className={styles.row}>
                          <span className={`${styles.rowIcon} ${styles.toneButter}`} aria-hidden="true">
                            <Trophy size={15} />
                          </span>
                          <div>
                            <p className={styles.rowTitle}>{award.title}</p>
                            {award.description && <p className={styles.rowDesc}>{award.description}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {variant === "page" && teacher.slug && <TeacherPostsSection teacherSlug={teacher.slug} shortName={shortName} />}

      {/* The standard teacher CTA that closes the asset detail pages, at page
          width. Signed-out only: a visitor with an account is not the audience
          for this ask on someone else's profile, which also keeps it out of the
          dashboard preview. */}
      <TeacherCtaBanner guestsOnly className={styles.teacherCta} />

      {teacher.slug && (
        <ShareAssetDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          kind="expert"
          handle={teacher.slug}
          title={displayName}
          campaign={EXPERT_PROFILE_SHARE_CAMPAIGN}
          heading="Share this profile"
          websiteUrl={websiteUrl}
          message={websiteUrl ? `Check out ${displayName}` : `Check out ${displayName} on Testkart`}
        />
      )}
    </div>
  );
};
