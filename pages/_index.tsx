import React from "react";
import { useHomepageData } from "../helpers/useHomepageData";
import { SEOHead } from "../components/SEOHead";
import { HomepageSearchHero } from "../components/HomepageSearchHero";
import { HomepageTopExams } from "../components/HomepageTopExams";
import { HomepageFeaturedCourses } from "../components/HomepageFeaturedCourses";
import { HomepageUgcNetSpotlight } from "../components/HomepageUgcNetSpotlight";
import { HomepageTeacherSpotlight } from "../components/HomepageTeacherSpotlight";
import { HomepageContentSection, TeacherProductCard, RatingStat, hasRating } from "../components/HomepageContentSection";
import { JoinTestkart } from "../components/JoinTestkart";
import { AppPromoBanner } from "../components/AppPromoBanner";
import { ExamNewsLatest } from "../components/ExamNewsLatest";
import type { HomepageTestItem, HomepageCourseItem, HomepageNoteItem } from "../endpoints/homepage/data_GET.schema";
import { itemPriceProps } from "../helpers/homepageItemUtils";
import { Placeholder } from "../helpers/placeholderImages";
import { WINTER_THEME_ENABLED } from "../helpers/winterTheme";
import { WinterPageSnow } from "../components/WinterSnowfall";
import { WinterSection } from "../components/WinterSection";
import styles from "./_index.module.css";

const HomePage: React.FC = () => {
  const { data, isFetching, isError, refetch } = useHomepageData();

  // Structured data for SEO
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://testkart.in/#website",
        name: "Testkart",
        url: "https://testkart.in",
        description: "India's online marketplace where teachers sell and students buy mock tests, courses, and study materials for exam preparation. Join thousands of educators and learners on Testkart.",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: "https://testkart.in/mock-test?search={search_term_string}",
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "EducationalOrganization",
        "@id": "https://testkart.in/#organization",
        name: "Testkart",
        url: "https://testkart.in",
        description: "India's online marketplace where teachers sell and students buy mock tests, courses, and study materials for exam preparation. Join thousands of educators and learners on Testkart.",
      },
      {
        "@type": "WebPage",
        "@id": "https://testkart.in/#webpage",
        url: "https://testkart.in/",
        name: "Testkart | India's Marketplace for Mock Tests, Courses & Study Notes",
        description: "India's online marketplace where teachers sell and students buy mock tests, courses, and study materials for exam preparation. Join thousands of educators and learners on Testkart.",
        isPartOf: {
          "@id": "https://testkart.in/#website",
        },
        about: {
          "@id": "https://testkart.in/#organization",
        },
      },
    ],
  };

  return (
    <>
      <SEOHead
        title="India's Marketplace for Mock Tests, Courses & Study Notes"
        description="India's online marketplace where teachers sell and students buy mock tests, courses, and study materials for exam preparation. Join thousands of educators and learners on Testkart."
        url="https://testkart.in/"
      />
      <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      <div className={styles.pageContainer}>
        {WINTER_THEME_ENABLED && <WinterPageSnow />}
        <HomepageSearchHero />

        <div className={styles.contentWrapper}>
          <WinterSection variant="exams">
            <HomepageTopExams productCounts={data?.topExamCounts} />
          </WinterSection>
          <WinterSection variant="ugc">
            <HomepageUgcNetSpotlight />
          </WinterSection>

          <WinterSection variant="mockTests">
          <HomepageContentSection
            title="Top mock tests this week"
            viewAllLink="/mock-test"
            items={(data?.topMockTests ?? []).slice(0, 4)}
            isLoading={isFetching}
            renderCard={(item: HomepageTestItem) => {
              const statsParts: string[] = [];
              if (item.rating != null) {
                statsParts.push(`⭐ ${item.rating}`);
              }

              return (
                <TeacherProductCard
                  link={`/mock-test/${item.slug}`}
                  teacherName={item.teacherName}
                  teacherAvatarUrl={item.teacherAvatarUrl}
                  teacherTagline={item.teacherTagline}
                  teacherYearsOfExperience={item.teacherYearsOfExperience}
                  teacherSlug={item.teacherSlug}
                  teacherIsVerified={item.teacherIsVerified}
                  productTitle={item.title}
                  examName={item.examName}
                  stats={statsParts.join(" · ")}
                  {...itemPriceProps(item.price, item.discountPrice)}
                  thumbnailUrl={item.thumbnailUrl}
                  placeholderUrl={Placeholder.TEST}
                />
              );
            }}
          />
          </WinterSection>

          <WinterSection variant="featured">
            <HomepageFeaturedCourses
              courses={data?.featuredCourses ?? []}
              isLoading={isFetching}
            />
          </WinterSection>

          <WinterSection variant="news">
            <ExamNewsLatest variant="home" />
          </WinterSection>

          {/* Popular courses hidden for now: Featured courses covers it. homepage/data still returns popularCourses.
          <HomepageContentSection
            title="Popular courses"
            viewAllLink="/course"
            items={(data?.popularCourses ?? []).slice(0, 4)}
            isLoading={isFetching}
            renderCard={(item: HomepageCourseItem) => (
              <TeacherProductCard
                link={`/course/${item.slug}`}
                teacherName={item.teacherName}
                teacherAvatarUrl={item.teacherAvatarUrl}
                teacherTagline={item.teacherTagline}
                teacherYearsOfExperience={item.teacherYearsOfExperience}
                teacherSlug={item.teacherSlug}
                teacherIsVerified={item.teacherIsVerified}
                productTitle={item.title}
                stats={`${item.totalLessons} lessons`}
                {...itemPriceProps(item.price, item.discountPrice, item.couponOffer ?? null)}
                thumbnailUrl={item.thumbnailUrl}
                placeholderUrl={Placeholder.COURSE}
              />
            )}
          />
          */}

          <WinterSection variant="notes">
          <HomepageContentSection
            title="Popular study notes"
            viewAllLink="/study-notes"
            items={(data?.popularNotes ?? []).slice(0, 8)}
            twoRows
            isLoading={isFetching}
            renderCard={(item: HomepageNoteItem) => (
              <TeacherProductCard
                link={`/study-notes/${item.slug}`}
                teacherName={item.teacherName}
                teacherAvatarUrl={item.teacherAvatarUrl}
                teacherTagline={item.teacherTagline}
                teacherYearsOfExperience={item.teacherYearsOfExperience}
                teacherSlug={item.teacherSlug}
                teacherIsVerified={item.teacherIsVerified}
                                productTitle={item.title}
                examName={item.examName}
                stats={
                  <>
                    <RatingStat rating={item.rating} reviewsCount={item.reviewsCount} />
                    {hasRating(item.rating) && item.pageCount ? " · " : null}
                    {item.pageCount ? `${item.pageCount} ${item.pageCount === 1 ? "page" : "pages"}` : null}
                  </>
                }
                {...itemPriceProps(item.price, item.discountPrice)}
              />
            )}
          />
          </WinterSection>

          <WinterSection variant="teachers">
            <HomepageTeacherSpotlight
              teachers={data?.popularTeachers ?? []}
              isLoading={isFetching}
              isError={isError && !data}
              onRetry={() => refetch()}
            />
          </WinterSection>

          <WinterSection variant="app">
            <AppPromoBanner
              title="Prepare on the go with the Testkart app"
              text="Mock tests, courses, study notes and live competitions on your Android phone, free to download."
            />
          </WinterSection>

          <WinterSection variant="join">
            <JoinTestkart />
          </WinterSection>
        </div>
      </div>
    </>
  );
};

export default HomePage;
