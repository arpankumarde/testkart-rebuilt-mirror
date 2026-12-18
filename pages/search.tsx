import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Search as SearchIcon, ArrowRight, PackageOpen, BookOpen, Layers, Star, User, Users, Library, FileText, Building2, Newspaper, GraduationCap, LayoutGrid } from 'lucide-react';
import { SEOHead } from '../components/SEOHead';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { ExamNewsListItem } from '../components/ExamNewsListItem';
import { useSearchIntentMenu } from '../components/SearchIntentMenu';
import { useHomepageSearch } from '../helpers/useHomepageSearch';
import { useSearchIntents, useSearchResults, MIN_SEARCH_LENGTH } from '../helpers/useSiteSearch';
import {
  EXAM_GUIDE_DESCRIPTION,
  EXAM_GUIDE_ICON,
  examGuidePath,
  parseSearchView,
  searchIntentOptions,
  searchPath,
  type SearchIntent,
  type SearchView,
} from '../helpers/searchIntents';
import { useDebounce } from '../helpers/useDebounce';
import { SearchTeacherItem, SearchOrganizationItem, SearchResultItem, OutputType as HomepageSearchOutput } from '../endpoints/homepage/search_GET.schema';
import type { OutputType as SearchIntentsOutput } from '../endpoints/search/intents_GET.schema';
import { TeacherProductCard } from '../components/HomepageContentSection';
import { ExpertResourceCard, type ExpertResourceFact } from '../components/ExpertResourceCard';
import { studyNoteFacts } from '../helpers/studyNoteFacts';
import { Placeholder } from '../helpers/placeholderImages';
import { bundlePriceProps, itemPriceProps } from '../helpers/homepageItemUtils';
import { getOrganizationProfilePath } from '../helpers/organizationRoutes';
import styles from './search.module.css';

const ORG_TYPE_LABELS: Record<string, string> = {
  coaching: 'Coaching institute',
  school: 'School',
  college: 'College',
  university: 'University',
  other: 'Organisation',
};

/* "All results" shows at most this many per category; an intent shows more of fewer categories. */
const ALL_RESULTS_PER_CATEGORY = 4;
const INTENT_RESULTS_PER_CATEGORY = 8;

const INTENT_TAB_LABELS: Record<SearchIntent, string> = {
  prepare: 'Study material',
  tutor: 'Teachers',
  news: 'News',
};

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en-IN')} ${count === 1 ? one : many}`;

/* Results with no thumbnail use the study notes card (tinted cover) instead of a stock placeholder image. */
const examFacts = (examName?: string | null): ExpertResourceFact[] =>
  examName && examName !== 'Unspecified' ? [{ key: 'exam', Icon: GraduationCap, text: examName }] : [];

const educatorOf = (item: SearchResultItem) => ({
  name: item.teacherName,
          slug: item.teacherSlug,
  avatarUrl: item.teacherAvatarUrl,
  isVerified: item.teacherIsVerified,
});

const TestRating = ({ rating, reviewsCount }: { rating: number; reviewsCount: number }) => (
  <span className={styles.testRating} aria-label={`Rated ${rating.toFixed(1)} out of 5 from ${plural(reviewsCount, 'review', 'reviews')}`}>
    <Star className={styles.testRatingStar} fill="currentColor" aria-hidden="true" />
    <span className={styles.testRatingValue}>{rating.toFixed(1)}</span>
    <span>({plural(reviewsCount, 'review', 'reviews')})</span>
  </span>
);

const OrganizationResultCard = ({ organization }: { organization: SearchOrganizationItem }) => {
  return (
    <Link
      to={getOrganizationProfilePath(organization.orgType, organization.slug)}
      className={styles.teacherCard}
    >
      <div className={styles.teacherAvatarWrapper}>
        {organization.logoUrl ? (
          <img src={organization.logoUrl} alt={organization.name} className={styles.teacherAvatar} />
        ) : (
          <div className={styles.teacherAvatarPlaceholder}>
            <Building2 size={24} className={styles.placeholderIcon} />
          </div>
        )}
      </div>
      <div className={styles.teacherInfo}>
        <div className={styles.teacherDisplayNameWrapper}>
          <h3 className={styles.teacherDisplayName}>{organization.name}</h3>
        </div>
        <p className={styles.teacherStats}>
          {ORG_TYPE_LABELS[organization.orgType] ?? 'Organisation'}
          {organization.location ? ` • ${organization.location}` : ''} • {organization.teacherCount}{' '}
          {organization.teacherCount === 1 ? 'teacher' : 'teachers'}
        </p>
      </div>
    </Link>
  );
};

const TeacherResultCard = ({ teacher }: { teacher: SearchTeacherItem }) => {
  return (
    <Link to={`/expert/${teacher.slug}`} className={styles.teacherCard}>
      <div className={styles.teacherAvatarWrapper}>
        {teacher.avatarUrl ? (
          <img src={teacher.avatarUrl} alt={teacher.displayName} className={styles.teacherAvatar} />
        ) : (
          <div className={styles.teacherAvatarPlaceholder}>
            <User size={24} className={styles.placeholderIcon} />
          </div>
        )}
      </div>
      <div className={styles.teacherInfo}>
        <div className={styles.teacherDisplayNameWrapper}>
          <h3 className={styles.teacherDisplayName}>{teacher.displayName}</h3>
          <VerifiedBadge isVerified={teacher.isVerified} size="sm" />
        </div>
        <p className={styles.teacherCardStats}>
          <span className={styles.teacherStat}>
            <Library size={14} aria-hidden="true" />
            {plural(teacher.resourceCount, 'Resource', 'Resources')}
          </span>
          <span className={styles.teacherStat}>
            <Users size={14} aria-hidden="true" />
            {plural(teacher.followerCount, 'Follower', 'Followers')}
          </span>
        </p>
      </div>
    </Link>
  );
};

const ProductSkeletons = ({ count }: { count: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className={styles.skeletonCard}>
        <Skeleton className={styles.skeletonThumb} />
        <div className={styles.skeletonContent}>
          <Skeleton className={styles.skeletonTitle} />
          <Skeleton className={styles.skeletonText} />
        </div>
      </div>
    ))}
  </>
);

const ProfileSkeletons = ({ count }: { count: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className={styles.skeletonTeacherCard}>
        <Skeleton className={styles.skeletonAvatar} />
        <div className={styles.skeletonTeacherInfo}>
          <Skeleton className={styles.skeletonTitle} />
          <Skeleton className={styles.skeletonText} />
        </div>
      </div>
    ))}
  </>
);

interface ResultSectionProps {
  icon: React.ElementType;
  title: string;
  count: number;
  viewAllTo?: string;
  children: React.ReactNode;
}

const ResultSection = ({ icon: Icon, title, count, viewAllTo, children }: ResultSectionProps) => (
  <section className={styles.section}>
    <div className={styles.sectionHeader}>
      <div className={styles.sectionTitleWrapper}>
        <Icon className={styles.sectionIcon} size={24} />
        <h2>{title} <span className={styles.count}>({count.toLocaleString('en-IN')})</span></h2>
      </div>
      {viewAllTo && count > 0 && (
        <Link to={viewAllTo} className={styles.viewAllLink}>
          View All <ArrowRight size={16} />
        </Link>
      )}
    </div>
    {children}
  </section>
);

type ResultLists = Pick<HomepageSearchOutput, 'tests' | 'courses' | 'products' | 'bundles' | 'teachers' | 'organizations' | 'news'>;
type SectionKey = keyof ResultLists;

const INTENT_SECTIONS: Record<SearchIntent | 'all', SectionKey[]> = {
  prepare: ['tests', 'courses', 'products', 'bundles'],
  tutor: ['teachers', 'organizations'],
  news: ['news'],
  all: ['tests', 'courses', 'products', 'bundles', 'teachers', 'organizations', 'news'],
};

interface ResultSectionsProps {
  sections: SectionKey[];
  lists: Partial<ResultLists> | undefined;
  /** Totals per section; a section without one shows how many it listed. */
  totals: Partial<Record<SectionKey, number>>;
  /** Loading shows skeletons for these sections (all of them, or the ones known to have results). */
  isLoading: boolean;
  perSection: number;
  query: string;
}

const ResultSections = ({ sections, lists, totals, isLoading, perSection, query }: ResultSectionsProps) => {
  const encodedQuery = encodeURIComponent(query);
  const items = <K extends SectionKey>(key: K): ResultLists[K] =>
    ((lists?.[key] ?? []) as ResultLists[K]).slice(0, perSection) as ResultLists[K];
  const visible = (key: SectionKey) =>
    sections.includes(key) && (isLoading ? totals[key] !== 0 : items(key).length > 0);
  const total = (key: SectionKey) => totals[key] ?? items(key).length;

  const tests = items('tests');
  const courses = items('courses');
  const products = items('products');
  const bundles = items('bundles');
  const teachers = items('teachers');
  const organizations = items('organizations');
  const news = items('news');
  const skeletons = Math.min(perSection, 4);

  return (
    <div className={styles.sectionsWrapper}>
      {visible('tests') && (
        <ResultSection icon={BookOpen} title="Mock Tests" count={total('tests')} viewAllTo={`/mock-test?search=${encodedQuery}`}>
          <div className={styles.grid}>
            {isLoading ? <ProductSkeletons count={skeletons} /> : tests.map(test => !test.thumbnailUrl ? (
              <ExpertResourceCard
                key={`test-${test.id}`}
                to={`/mock-test/${test.slug}`}
                kind="test"
                title={test.title.trim()}
                rating={test.rating ?? null}
                ratingsCount={test.reviewsCount ?? 0}
                facts={examFacts(test.examName)}
                educator={educatorOf(test)}
                price={itemPriceProps(test.price, test.discountPrice)}
              />
            ) : (
              <TeacherProductCard
                key={`test-${test.id}`}
                link={`/mock-test/${test.slug}`}
                teacherName={test.teacherName}
                teacherAvatarUrl={test.teacherAvatarUrl}
                teacherTagline={test.teacherTagline}
                teacherYearsOfExperience={test.teacherYearsOfExperience}
                teacherSlug={test.teacherSlug}
                teacherIsVerified={test.teacherIsVerified}
                productTitle={test.title}
                examName={test.examName}
                stats={test.rating != null && test.reviewsCount ? (
                  <TestRating rating={test.rating} reviewsCount={test.reviewsCount} />
                ) : undefined}
                {...itemPriceProps(test.price, test.discountPrice)}
                thumbnailUrl={test.thumbnailUrl}
                placeholderUrl={Placeholder.TEST}
              />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('courses') && (
        <ResultSection icon={GraduationCap} title="Courses" count={total('courses')} viewAllTo={`/course?search=${encodedQuery}`}>
          <div className={styles.grid}>
            {isLoading ? <ProductSkeletons count={skeletons} /> : courses.map(course => !course.thumbnailUrl ? (
              <ExpertResourceCard
                key={`course-${course.id}`}
                to={`/course/${course.slug}`}
                kind="course"
                title={course.title.trim()}
                facts={examFacts(course.category)}
                educator={educatorOf(course)}
                price={itemPriceProps(course.price, course.discountPrice, course.couponOffer ?? null)}
              />
            ) : (
              <TeacherProductCard
                key={`course-${course.id}`}
                link={`/course/${course.slug}`}
                teacherName={course.teacherName}
                teacherAvatarUrl={course.teacherAvatarUrl}
                teacherTagline={course.teacherTagline}
                teacherYearsOfExperience={course.teacherYearsOfExperience}
                teacherSlug={course.teacherSlug}
                teacherIsVerified={course.teacherIsVerified}
                productTitle={course.title}
                {...itemPriceProps(course.price, course.discountPrice, course.couponOffer ?? null)}
                thumbnailUrl={course.thumbnailUrl}
                placeholderUrl={Placeholder.COURSE}
              />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('products') && (
        <ResultSection icon={FileText} title="Notes & PDFs" count={total('products')} viewAllTo={`/study-notes?search=${encodedQuery}`}>
          <div className={`${styles.grid} ${styles.notesGrid}`}>
            {isLoading ? <ProductSkeletons count={skeletons} /> : products.map(product => (
              <ExpertResourceCard
                key={`product-${product.id}`}
                to={`/study-notes/${product.slug}`}
                kind="notes"
                title={product.title.trim()}
                thumbnailUrl={product.thumbnailUrl}
                rating={product.rating ?? null}
                ratingsCount={product.reviewsCount ?? 0}
                facts={studyNoteFacts({ examName: product.examName, pageCount: product.pageCount, fileCount: product.fileCount ?? 0 })}
                educator={{
                  name: product.teacherName,
          slug: product.teacherSlug,
                  avatarUrl: product.teacherAvatarUrl,
                  isVerified: product.teacherIsVerified,
                }}
                price={itemPriceProps(product.price, product.discountPrice)}
              />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('bundles') && (
        <ResultSection icon={Layers} title="Bundles" count={total('bundles')} viewAllTo={`/bundles?search=${encodedQuery}`}>
          <div className={styles.grid}>
            {isLoading ? <ProductSkeletons count={skeletons} /> : bundles.map(bundle => !bundle.thumbnailUrl ? (
              <ExpertResourceCard
                key={`bundle-${bundle.id}`}
                to={`/bundles/${bundle.slug}`}
                kind="bundle"
                title={bundle.title.trim()}
                facts={bundle.itemCount ? [{ key: 'items', Icon: Layers, text: plural(bundle.itemCount, 'item', 'items') }] : []}
                educator={educatorOf(bundle)}
                price={bundlePriceProps(bundle.price, bundle.originalPrice)}
              />
            ) : (
              <TeacherProductCard
                key={`bundle-${bundle.id}`}
                link={`/bundles/${bundle.slug}`}
                teacherName={bundle.teacherName}
                teacherAvatarUrl={bundle.teacherAvatarUrl}
                teacherTagline={bundle.teacherTagline}
                teacherYearsOfExperience={bundle.teacherYearsOfExperience}
                teacherSlug={bundle.teacherSlug}
                teacherIsVerified={bundle.teacherIsVerified}
                productTitle={bundle.title}
                stats={`${bundle.itemCount} items`}
                {...bundlePriceProps(bundle.price, bundle.originalPrice)}
                thumbnailUrl={bundle.thumbnailUrl}
                placeholderUrl={Placeholder.BUNDLE}
              />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('teachers') && (
        <ResultSection icon={User} title="Teachers" count={total('teachers')}>
          <div className={styles.profileGrid}>
            {isLoading ? <ProfileSkeletons count={skeletons} /> : teachers.map(teacher => (
              <TeacherResultCard key={`teacher-${teacher.id}`} teacher={teacher} />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('organizations') && (
        <ResultSection icon={Building2} title="Organisations" count={total('organizations')}>
          <div className={styles.profileGrid}>
            {isLoading ? <ProfileSkeletons count={skeletons} /> : organizations.map(organization => (
              <OrganizationResultCard key={`organization-${organization.id}`} organization={organization} />
            ))}
          </div>
        </ResultSection>
      )}

      {visible('news') && (
        <ResultSection icon={Newspaper} title="News" count={total('news')} viewAllTo={`/exam-news?q=${encodedQuery}`}>
          <div className={styles.newsList}>
            {isLoading ? Array.from({ length: skeletons }, (_, i) => (
              <div key={i} className={styles.skeletonNewsRow}>
                <Skeleton className={styles.skeletonTitle} />
                <Skeleton className={styles.skeletonText} />
              </div>
            )) : news.map(item => (
              <ExamNewsListItem key={`news-${item.id}`} item={item} headingLevel="h3" />
            ))}
          </div>
        </ResultSection>
      )}
    </div>
  );
};

const NoResults = ({ query }: { query: string }) => (
  <div className={styles.emptyState}>
    <PackageOpen size={48} className={styles.emptyIcon} />
    <h2>No results found</h2>
    <p>We couldn't find anything matching "{query}". Try an exam name such as SSC CGL or NEET, or check the spelling.</p>
  </div>
);

const ExamGuideLinks = ({ exams }: { exams: SearchIntentsOutput['exams'] }) => (
  <div className={styles.guideLinks}>
    {exams.map((exam) => (
      <Link key={exam.examSlug} to={examGuidePath(exam.examSlug)} className={styles.guideChip}>
        {exam.examName}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    ))}
  </div>
);

/* The first step for a new query: ask what the student is after instead of listing everything. */
const IntentPicker = ({ query, data }: { query: string; data: SearchIntentsOutput }) => {
  const options = searchIntentOptions(data);
  const GuideIcon = EXAM_GUIDE_ICON;

  return (
    <section className={styles.picker} aria-labelledby="search-intent-heading">
      <h2 id="search-intent-heading" className={styles.pickerHeading}>What are you looking for?</h2>
      <p className={styles.pickerLead}>Pick one and we will show only what fits.</p>
      <div className={styles.intentGrid}>
        {options.map(({ intent, Icon, tone, title, description, summary }) => (
          <Link key={intent} to={searchPath(query, intent)} className={styles.intentCard}>
            <span className={`${styles.intentIcon} ${styles[tone]}`} aria-hidden="true">
              <Icon size={22} />
            </span>
            <span className={styles.intentText}>
              <span className={styles.intentTitle}>{title}</span>
              <span className={styles.intentDescription}>{description}</span>
              <span className={styles.intentSummary}>{summary}</span>
            </span>
            <ArrowRight size={18} className={styles.intentArrow} aria-hidden="true" />
          </Link>
        ))}
        {data.exams.length > 0 && (
          <div className={styles.intentCard}>
            <span className={`${styles.intentIcon} ${styles.sage}`} aria-hidden="true">
              <GuideIcon size={22} />
            </span>
            <span className={styles.intentText}>
              <span className={styles.intentTitle}>{data.exams.length === 1 ? `${data.exams[0].examName} exam guide` : `${data.label} exam guides`}</span>
              <span className={styles.intentDescription}>{EXAM_GUIDE_DESCRIPTION}</span>
              <ExamGuideLinks exams={data.exams} />
            </span>
          </div>
        )}
      </div>
      <Link to={searchPath(query, 'all')} className={styles.allResultsLink}>
        Or see everything that matches "{query}" <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
};

const PickerSkeleton = () => (
  <div className={styles.picker} aria-busy="true">
    <Skeleton className={styles.skeletonTitle} />
    <div className={styles.intentGrid}>
      {[0, 1, 2].map((i) => (
        <div key={i} className={styles.intentCard}>
          <Skeleton className={styles.skeletonAvatar} />
          <div className={styles.skeletonTeacherInfo}>
            <Skeleton className={styles.skeletonTitle} />
            <Skeleton className={styles.skeletonText} />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const IntentTabs = ({ query, view, data }: { query: string; view: SearchView; data: SearchIntentsOutput | undefined }) => {
  const options = data ? searchIntentOptions(data) : [];
  return (
    <nav className={styles.intentTabs} aria-label="Search results type">
      {options.map(({ intent, Icon, total }) => (
        <Link
          key={intent}
          to={searchPath(query, intent)}
          className={`${styles.intentTab} ${view === intent ? styles.intentTabActive : ''}`}
          aria-current={view === intent ? 'page' : undefined}
        >
          <Icon size={16} aria-hidden="true" />
          {INTENT_TAB_LABELS[intent]}
          <span className={styles.intentTabCount}>{total.toLocaleString('en-IN')}</span>
        </Link>
      ))}
      <Link
        to={searchPath(query, 'all')}
        className={`${styles.intentTab} ${view === 'all' ? styles.intentTabActive : ''}`}
        aria-current={view === 'all' ? 'page' : undefined}
      >
        <LayoutGrid size={16} aria-hidden="true" />
        All results
      </Link>
    </nav>
  );
};

export default function SearchPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = (searchParams.get('q') || '').trim();
  const view = parseSearchView(searchParams.get('for'));
  const intent: SearchIntent | null = view && view !== 'all' ? view : null;
  const [searchInput, setSearchInput] = useState(query);
  const intentMenu = useSearchIntentMenu(searchInput === query ? '' : searchInput);

  useEffect(() => {
    setSearchInput(query);
  }, [query]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      intentMenu.recordSearch(searchInput);
      navigate(searchPath(searchInput));
    }
  };

  const tooShort = query.length > 0 && query.length < MIN_SEARCH_LENGTH;
  const intents = useSearchIntents(query);
  const results = useSearchResults(query, intent, INTENT_RESULTS_PER_CATEGORY);
  const debouncedQuery = useDebounce(view === 'all' ? query : '', 300);
  const allResults = useHomepageSearch(debouncedQuery, ALL_RESULTS_PER_CATEGORY);

  const options = intents.data ? searchIntentOptions(intents.data) : [];
  const nothingFound = !!intents.data && options.length === 0 && intents.data.exams.length === 0;

  // One kind of result and no exam guide to offer: nothing to ask, so go straight to it.
  const onlyIntent = !view && intents.data && options.length === 1 && intents.data.exams.length === 0 ? options[0].intent : null;
  useEffect(() => {
    if (onlyIntent) navigate(searchPath(query, onlyIntent), { replace: true });
  }, [onlyIntent, query, navigate]);

  const counts = intents.data?.counts;
  const intentTotals: Partial<Record<SectionKey, number>> = counts
    ? {
        tests: counts.prepare.tests,
        courses: counts.prepare.courses,
        products: counts.prepare.notes,
        bundles: counts.prepare.bundles,
        teachers: counts.tutor.teachers,
        organizations: counts.tutor.organizations,
        news: counts.news.total,
      }
    : {};

  let body: React.ReactNode;
  if (!query) {
    body = (
      <div className={styles.emptyState}>
        <SearchIcon size={48} className={styles.emptyIcon} />
        <h2>Start your search</h2>
        <p>Type an exam, subject or teacher in the search bar above.</p>
      </div>
    );
  } else if (tooShort) {
    body = (
      <div className={styles.emptyState}>
        <SearchIcon size={48} className={styles.emptyIcon} />
        <h2>Keep typing</h2>
        <p>Type at least {MIN_SEARCH_LENGTH} characters to search.</p>
      </div>
    );
  } else if (view === 'all') {
    const data = allResults.data;
    const loading = allResults.isFetching || debouncedQuery !== query;
    body = !loading && !(data && data.totalResults > 0) ? (
      <NoResults query={query} />
    ) : (
      <ResultSections
        sections={INTENT_SECTIONS.all}
        lists={data}
        totals={{ teachers: data?.teacherTotal }}
        isLoading={loading}
        perSection={ALL_RESULTS_PER_CATEGORY}
        query={query}
      />
    );
  } else if (intents.isError || (intent && results.isError)) {
    body = (
      <div className={styles.emptyState}>
        <PackageOpen size={48} className={styles.emptyIcon} />
        <h2>Search is not responding</h2>
        <p>Please try again in a moment.</p>
      </div>
    );
  } else if (!intent) {
    body = !intents.data || onlyIntent ? <PickerSkeleton /> : nothingFound ? <NoResults query={query} /> : <IntentPicker query={query} data={intents.data} />;
  } else {
    const empty = !!counts && INTENT_SECTIONS[intent].every((key) => intentTotals[key] === 0);
    body = empty ? (
      <NoResults query={query} />
    ) : (
      <ResultSections
        sections={INTENT_SECTIONS[intent]}
        lists={results.data}
        totals={intentTotals}
        isLoading={results.isLoading || !counts}
        perSection={INTENT_RESULTS_PER_CATEGORY}
        query={query}
      />
    );
  }

  const showTabs = !!query && !tooShort && view !== null && !nothingFound;

  return (
    <div className={styles.container}>
      <SEOHead
        title={query ? `Search results for "${query}"` : 'Search Testkart'} appendSiteName={!!query}
        description={query ? `Search results for ${query} on Testkart` : "Search Testkart for mock tests, courses, study notes, exams, teachers and exam news."}
        noIndex
      />

      <div className={styles.header}>
        <div className={styles.headerContent}>
          <h1 className={styles.pageTitle}>
            {query ? `Results for "${query}"` : 'Search Testkart'}
          </h1>
          <form onSubmit={handleSearch} className={`${styles.searchForm} tk-flow`}>
            <div className={styles.searchWrapper}>
              <SearchIcon className={styles.searchIcon} size={20} />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search an exam, subject or teacher..."
                aria-label="Search Testkart"
                value={searchInput}
                onChange={(e) => { setSearchInput(e.target.value); intentMenu.recordChange(e.target.value); }}
                {...intentMenu.inputProps}
              />
              {intentMenu.menu}
            </div>
            <Button type="submit" size="lg" className={styles.searchButton}>
              Search
            </Button>
          </form>
          {showTabs && <IntentTabs query={query} view={view} data={intents.data} />}
          {showTabs && intent === 'prepare' && intents.data && intents.data.exams.length > 0 && (
            <div className={styles.guideRow}>
              <span className={styles.guideRowLabel}>Exam guide:</span>
              <ExamGuideLinks exams={intents.data.exams} />
            </div>
          )}
        </div>
      </div>

      <div className={styles.resultsContainer}>{body}</div>
    </div>
  );
}
