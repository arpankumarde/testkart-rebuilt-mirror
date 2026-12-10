import React, { useState, useCallback, useEffect } from "react";
import { WinterHeaderScene, winterHeaderHost } from "../components/WinterHeaderScene";
import { useSearchParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet";
import { LIVE_TESTS_PATH } from "../helpers/liveTestRoutes";
import { SEOHead } from "../components/SEOHead";
import { UpcomingLiveTestsSection } from "../components/UpcomingLiveTestsSection";
import { Button } from "../components/Button";

import { useTestsQuery } from "../helpers/useTestsQuery";
import { useCatalogueFeaturedQuery } from "../helpers/useCatalogueFeatured";
import { CatalogueFeaturedRow } from "../components/CatalogueFeaturedRow";
import { TeacherProductCard } from "../components/HomepageContentSection";
import { Placeholder } from "../helpers/placeholderImages";
import { itemPriceProps } from "../helpers/homepageItemUtils";
import { serializeForInlineScript } from "../helpers/serializeForInlineScript";
import { Skeleton } from "../components/Skeleton";
import { Search } from "lucide-react";
import { Input } from "../components/Input";
import { useDebounce } from "../helpers/useDebounce";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/Select";
import { InputType, TestListItem } from "../endpoints/tests/list_GET.schema";
import styles from "./mock-test.module.css";

type SortValue = NonNullable<InputType["sortBy"]>;

const SORT_OPTIONS: { value: SortValue; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "popular", label: "Most Popular" },
  { value: "rating", label: "Highest Rated" },
];

const DEFAULT_SORT: SortValue = "popular";

const parseSort = (raw: string | null): SortValue =>
  SORT_OPTIONS.find((opt) => opt.value === raw)?.value ?? DEFAULT_SORT;

const ITEMS_PER_PAGE = 12;

const OnlineMockTestsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const sortBy = parseSort(searchParams.get("sort"));
  const urlSearch = searchParams.get("search") || "";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(urlSearch);
  const debouncedSearch = useDebounce(search, 300);
  const [allTests, setAllTests] = useState<TestListItem[]>([]);

  // Sort and search live in the URL (same param names as /study-notes) so a
  // filtered view can be shared or reloaded. Page is not kept there because
  // Load More accumulates pages in memory. Unrelated params are left alone.
  const updateParam = useCallback(
    (key: string, value: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Typing reaches the URL once the debounce settles; a URL change that did
  // not come from typing (a link back to /mock-test) is copied into the box.
  useEffect(() => {
    if (debouncedSearch !== urlSearch) updateParam("search", debouncedSearch);
  }, [debouncedSearch]);

  useEffect(() => {
    if (urlSearch !== debouncedSearch) setSearch(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    setPage(1);
    setAllTests([]);
  }, [debouncedSearch, sortBy]);

  // Query with pagination parameters
  const queryFilters = React.useMemo(
    () => ({
      sortBy,
      search: debouncedSearch || undefined,
      page: page.toString(),
      limit: ITEMS_PER_PAGE.toString(),
    }),
    [sortBy, debouncedSearch, page],
  );

  const { data, isFetching, error } = useTestsQuery(queryFilters);

  // The admin-picked Featured row leads the default view only; its tests leave the grid below it.
  const showFeatured = !debouncedSearch && sortBy === DEFAULT_SORT;
  const { data: featured } = useCatalogueFeaturedQuery("tests", showFeatured);
  const featuredTests = showFeatured ? featured?.items ?? [] : [];
  const featuredIds = new Set(featuredTests.map((test) => test.id));

  // The server HTML has no effects, so page 1 renders straight from the prefetched query
  // until the effect below copies it into allTests.
  const shownTests =
    allTests.length === 0 && page === 1 && data?.pagination.page === 1 ? data.tests : allTests;

  useEffect(() => {
    if (data && data.pagination.page === page) {
      setAllTests((prev) => {
        if (page === 1) return data.tests;
        
        const existingIds = new Set(prev.map(t => t.id));
        const newTests = data.tests.filter(t => !existingIds.has(t.id));
        return [...prev, ...newTests];
      });
    }
  }, [data, page]);

  const handleSortChange = useCallback(
    (value: string) => {
      const next = parseSort(value);
      updateParam("sort", next === DEFAULT_SORT ? null : next);
      setPage(1);
    },
    [updateParam],
  );

  const canonicalUrl = "https://testkart.in/mock-test";
  const pageTitle = "Online Mock Tests | Testkart";
  const pageDescription =
    "Explore comprehensive online mock tests for SSC, Banking, Railways, UPSC, and more. Practice with expert-created test series to ace your competitive exams. Start your preparation today on Testkart.";

  // Generate structured data
  const structuredData = React.useMemo(() => {
    const schemas: any[] = [
      // CollectionPage Schema
      {
        "@type": "CollectionPage",
        name: "Online Mock Tests",
        description: "Browse all available mock tests on Testkart",
        url: canonicalUrl,
      },
      // WebPage Schema
      {
        "@type": "WebPage",
        name: pageTitle,
        description: pageDescription,
        url: canonicalUrl,
      },
      // BreadcrumbList Schema
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://testkart.in",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Online Mock Tests",
            item: canonicalUrl,
          },
        ],
      },
    ];

    // Add ItemList schema only when tests are available
    if (data && data.tests && data.tests.length > 0) {
      schemas.push({
        "@type": "ItemList",
        itemListElement: data.tests.map((test, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `https://testkart.in/mock-test/${test.slug}`,
          name: test.title,
          description: test.description || test.title,
        })),
      });
    }

    return {
      "@context": "https://schema.org",
      "@graph": schemas,
    };
  }, [data]);

  const renderTestCard = (test: TestListItem) => (
    <TeacherProductCard
      key={test.id}
      link={"/mock-test/" + test.slug}
      teacherName={test.teacherName}
      teacherAvatarUrl={test.teacherAvatarUrl}
      teacherTagline={test.teacherTagline}
      teacherYearsOfExperience={test.teacherYearsOfExperience}
      teacherSlug={test.teacherSlug}
      teacherIsVerified={test.teacherIsVerified}
      productTitle={test.title}
      examName={test.examName}
      stats={test.rating ? `⭐ ${test.rating}` : undefined}
      {...itemPriceProps(test.price, test.discountPrice)}
      thumbnailUrl={test.thumbnailUrl}
      placeholderUrl={Placeholder.TEST}
    />
  );

  const renderContent = () => {
    if (isFetching && page === 1) {
      return Array.from({ length: 6 }).map((_, index) => (
        <div key={index} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-3)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", padding: "var(--spacing-4)" }}>
          <div style={{ display: "flex", gap: "var(--spacing-3)", alignItems: "center" }}>
            <Skeleton style={{ width: 36, height: 36, borderRadius: "50%" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-1)", flex: 1 }}>
              <Skeleton style={{ height: 14, width: 100 }} />
              <Skeleton style={{ height: 12, width: 150 }} />
            </div>
          </div>
          <Skeleton style={{ height: 20, width: "100%", marginTop: "var(--spacing-2)" }} />
          <Skeleton style={{ width: "100%", aspectRatio: "16/9", borderRadius: "var(--radius)" }} />
        </div>
      ));
    }

    if (error && page === 1) {
      return (
        <div className={styles.stateContainer}>
          <p className={styles.errorText}>
            Failed to load tests. Please try again later.
          </p>
        </div>
      );
    }

    if (!isFetching && shownTests.length === 0) {
      return (
        <div className={styles.stateContainer}>
          <p>No mock tests are available at the moment.</p>
          <p>Please check back later!</p>
        </div>
      );
    }

    return (
      <>
        {shownTests.filter((test) => !featuredIds.has(test.id)).map(renderTestCard)}
        {data && data.pagination.page < data.pagination.totalPages && (
          <div className={styles.loadMoreContainer}>
            <p className={styles.loadMoreInfo}>
              Showing {shownTests.length} of {data.pagination.totalCount}
            </p>
            <Button
              onClick={() => setPage((p) => p + 1)}
              disabled={isFetching}
              variant="outline"
            >
              {isFetching ? "Loading..." : "Load More"}
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <>
      <SEOHead
        title="Browse Online Mock Tests"
        description="Discover thousands of expert-created mock tests for JEE, NEET, UPSC, SSC, Banking exams and more. Practice with instant results and improve your performance."
        url={canonicalUrl}
      />
      <Helmet>
        {/* Structured Data (JSON-LD) */}
        <script type="application/ld+json">
          {serializeForInlineScript(structuredData)}
        </script>
      </Helmet>
      <div className={styles.pageContainer}>
        <header className={`${styles.pageHeader} ${winterHeaderHost}`}>
          <WinterHeaderScene layout="centered" />
          <h1>Online Mock Tests – Practice Tests for JEE, NEET, UPSC, SSC & Banking</h1>
          <p>
            Find the perfect mock test to sharpen your skills and boost your
            confidence.
          </p>
          <div className={styles.sectionTabs} role="tablist" aria-label="Mock test sections">
            <span className={`${styles.sectionTab} ${styles.sectionTabActive}`} role="tab" aria-selected="true">
              All Mock Tests
            </span>
            <Link to={LIVE_TESTS_PATH} className={styles.sectionTab}>
              Live Tests
            </Link>
          </div>
        </header>

        <main className={styles.mainContent}>
          <div className={styles.testsSection}>
            <UpcomingLiveTestsSection title="Live tests now and coming up" />
            <div className={styles.sortBar}>
              <p className={styles.resultsCount}>
                {isFetching && page === 1 ? (
                  <Skeleton style={{ width: "100px", height: "20px" }} />
                ) : (
                  <>Found <strong>{data?.pagination.totalCount || 0}</strong> tests</>
                )}
              </p>
              <div className={styles.searchContainer}>
                <Search className={styles.searchIcon} size={18} />
                <Input
                  type="search"
                  placeholder="Search by title..."
                  className={styles.searchInput}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className={styles.sortControls}>
                <label className={styles.sortLabel}>Sort by:</label>
                <Select
                  value={sortBy}
                  onValueChange={handleSortChange}
                >
                  <SelectTrigger className={styles.sortTrigger}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {featuredTests.length > 0 && (
              <CatalogueFeaturedRow title="Featured test series">
                {featuredTests.map(renderTestCard)}
              </CatalogueFeaturedRow>
            )}
            <div className={styles.testsGrid}>{renderContent()}</div>
          </div>
        </main>
      </div>
    </>
  );
};

export default OnlineMockTestsPage;
