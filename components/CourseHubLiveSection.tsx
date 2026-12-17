import React, { useId } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "./Button";
import { LiveCourseCard } from "./LiveCourseCard";
import { LuckyDwarfSectionPeek, sectionPeekHost } from "./LuckyDwarfSectionPeek";
import type { LiveCourseSummary } from "../helpers/liveCourseData";
import { LIVE_COURSE_LIST_PATH } from "../helpers/liveCourseRules";
import styles from "./CourseHubLiveSection.module.css";

const MAX_SHOWN = 4;
const VIEW_ALL_ABOVE = 2;

/** The live courses that lead /course. Draws nothing when there are none. */
export const CourseHubLiveSection: React.FC<{
  courses: LiveCourseSummary[];
  /* The page's own course grid, so live and recorded cards share columns. */
  gridClassName: string;
}> = ({ courses, gridClassName }) => {
  const headingId = useId();
  if (courses.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={`${styles.head} ${sectionPeekHost}`}>
        <h2 id={headingId} className={styles.title}>
          Live Courses
        </h2>
        {courses.length > VIEW_ALL_ABOVE && (
          <Button asChild variant="outline" size="sm">
            <Link to={LIVE_COURSE_LIST_PATH} aria-label="View all live courses">
              View All
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        )}
        <LuckyDwarfSectionPeek spot="liveCourses" />
      </div>
      <div className={gridClassName}>
        {courses.slice(0, MAX_SHOWN).map((course) => (
          <LiveCourseCard key={course.id} course={course} />
        ))}
      </div>
    </section>
  );
};