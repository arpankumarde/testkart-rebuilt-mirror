import type { PagePrefetchFn } from "@floot/prefetch";
import { fetchHomepageDataServer } from "../helpers/fetchHomepageDataServer";
import { fetchHomepageExamSpotlightsServer } from "../helpers/fetchHomepageExamSpotlightsServer";
import { fetchTestsListServer } from "../helpers/fetchTestsListServer";
import { fetchShopProductsListServer } from "../helpers/fetchShopProductsListServer";
import { fetchCoursesListServer } from "../helpers/fetchCoursesListServer";
import { fetchCourseDetailsServer } from "../helpers/fetchCourseDetailsServer";
import { prefetchHomepageNews } from "../helpers/examNewsLatestPrefetch";
import { HUB_CACHE_SECONDS } from "../helpers/hubListingQueries";
import { currentAffairsPublicServer } from "../helpers/currentAffairsPublicServer";
import { quizCatalogueFilters } from "../helpers/currentAffairsMockTests";
import { ugcNetTestsFilters,ugcNetNotesFilters } from "../helpers/ugcNetSpotlightQueries";
import { spotlightQueryKey,spotlightCourseFilters,spotlightCourseKey,showsSpotlightCourse } from "../helpers/homepageExamSpotlight";

const prefetchExamSpotlights:PagePrefetchFn=async({qc})=>{
  const {exams}=await qc.fetchQuery({queryKey:spotlightQueryKey,queryFn:async()=>({exams:await fetchHomepageExamSpotlightsServer()})});
  await Promise.all(exams.map(async exam=>{
    const testsFilters=ugcNetTestsFilters(exam.examId);
    const notesFilters=ugcNetNotesFilters(exam.examId);
    await Promise.all([
      qc.prefetchQuery({queryKey:["tests","list",testsFilters],queryFn:()=>fetchTestsListServer(testsFilters)}),
      qc.prefetchQuery({queryKey:["shop","products",notesFilters],queryFn:()=>fetchShopProductsListServer(notesFilters)}),
      (async()=>{
        if(!showsSpotlightCourse(exam))return;
        const courses=await qc.fetchQuery({queryKey:spotlightCourseKey(exam.examId),queryFn:()=>fetchCoursesListServer(spotlightCourseFilters(exam.examId))});
        const featured=courses.courses[0];
        if(featured)await qc.prefetchQuery({queryKey:["public","courses","details",featured.slug],queryFn:()=>fetchCourseDetailsServer(featured.slug)});
      })(),
    ]);
  }));
};
export const prefetch:PagePrefetchFn=async(ctx)=>{
  const {qc}=ctx;
  await Promise.all([
    qc.prefetchQuery({queryKey:["homepage","data"],queryFn:()=>fetchHomepageDataServer()}).catch(error=>console.error("Error prefetching homepage data:",error)),
    Promise.resolve(prefetchExamSpotlights(ctx)).catch(error=>console.error("Error prefetching exam spotlights:",error)),
    prefetchHomepageNews(qc),
    qc.prefetchQuery({queryKey:["current-affairs","list",quizCatalogueFilters()],queryFn:()=>currentAffairsPublicServer.fetchList(quizCatalogueFilters())}),
  ]);
  return {maxAge:HUB_CACHE_SECONDS.home};
};