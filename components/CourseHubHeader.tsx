import React from "react";
import { Link } from "react-router-dom";
import { WinterHeaderScene, winterHeaderHost } from "./WinterHeaderScene";
import { GROUP_LESSON_LIST_PATH } from "../helpers/groupLessonRoutes";
import { useLiveCoursesQuery } from "../helpers/useLiveCourses";
import styles from "./CourseHubHeader.module.css";

type CourseHubSection = "all" | "live";

const SECTIONS: { id: CourseHubSection; label: string; to: string }[] = [
  { id: "all", label: "All Courses", to: "/course" },
  { id: "live", label: "Live Courses", to: GROUP_LESSON_LIST_PATH },
];

/*
 * Shared header for /course and /course/live. The section switch sits above
 * the title so it stays in the same place whichever page is open, whatever
 * the length of each page's title. It is shown only when at least one live
 * course is open; the list uses the same query key as the /course/live page
 * and both pages' prefetch, so it is normally known on first paint.
 */
export function CourseHubHeader({
  active,
  title,
  subtitle,
}: {
  active: CourseHubSection;
  title: string;
  subtitle: string;
}) {
  const { data: openLive } = useLiveCoursesQuery({ limit: 60 });
  const showTabs = (openLive?.courses.length ?? 0) > 0;

  return (
    <header className={`${styles.header} ${winterHeaderHost}`}>
      <WinterHeaderScene layout="centered" />
      {showTabs && (
        <nav className={styles.tabs} aria-label="Course sections">
          {SECTIONS.map((section) =>
            section.id === active ? (
              <span key={section.id} className={`${styles.tab} ${styles.tabActive}`} aria-current="page">
                {section.label}
              </span>
            ) : (
              <Link key={section.id} to={section.to} className={styles.tab}>
                {section.label}
              </Link>
            ),
          )}
        </nav>
      )}
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.subtitle}>{subtitle}</p>
    </header>
  );
}
