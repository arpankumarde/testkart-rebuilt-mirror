import React from "react";
import { Link } from "react-router-dom";
import { Video, Users, ArrowRight, Clock, CalendarDays } from "lucide-react";
import { useMentorshipTeacherOfferingsQuery } from "../helpers/useMentorship";
import { useLiveCoursesQuery } from "../helpers/useLiveCourses";
import { LIVE_COURSE_LIST_PATH, formatIstDate, liveCoursePath } from "../helpers/liveCourseRules";
import { liveBookingPath } from "../helpers/liveBookingRoutes";
import { trialPriceFor, classLengthName, LiveClassMinutes } from "../helpers/livePricing";
import { LiveSessionDateTile } from "./LiveSession";
import styles from "./TeacherLiveTeachingCard.module.css";

interface TeacherLiveTeachingCardProps {
  teacherId: number;
  teacherSlug: string | null;
  teacherName: string;
  /* The profile's own section and heading classes, so this lines up with the other sections. */
  className?: string;
  titleClassName?: string;
  /* Shown in place of the section once both lookups finish with nothing to offer. */
  fallback?: React.ReactNode;
}

const formatPrice = (price: number) => `₹${price.toLocaleString("en-IN")}`;

const TONES = ["lavender", "blue", "sage"] as const;

/**
 * "Learn live" section on the public teacher profile. It shows only for a
 * teacher approved for live teaching who has switched on 1:1 sessions (with a
 * valid rate), or who has a live course open for enrolment; everyone else gets
 * nothing while it loads, then the fallback (nothing unless one is passed).
 * The profile places it in the catalogue's slot when the teacher has published
 * nothing, and below the catalogue otherwise. The intro
 * video and the 1:1 offer share one card: the video fills its left side on
 * wide screens and its top on narrow ones. The offer shows one tile per class
 * length (trial price, then the class price) that opens the booking page at
 * that length.
 * Data comes from mentorship/teacher-offerings_GET and live-courses/list_GET,
 * not from teachers/profile_GET, so the profile's SSR cache and structured data
 * are untouched.
 */
export const TeacherLiveTeachingCard: React.FC<TeacherLiveTeachingCardProps> = ({
  teacherId,
  teacherSlug,
  teacherName,
  className,
  titleClassName,
  fallback = null,
}) => {
  const offeringsQuery = useMentorshipTeacherOfferingsQuery(teacherId);
  const liveCoursesQuery = useLiveCoursesQuery({ teacherId, limit: 3 });

  const offerings = offeringsQuery.data;
  const prices = offerings?.enabled ? offerings.prices : null;
  const durations = prices ? offerings!.durations : [];
  const groupLessons = liveCoursesQuery.data?.courses ?? [];
  const introVideoUrl = offerings?.introVideoUrl ?? null;

  if (durations.length === 0 && groupLessons.length === 0) {
    return offeringsQuery.isLoading || liveCoursesQuery.isLoading ? null : <>{fallback}</>;
  }

  const hasPrivate = durations.length > 0 && !!prices;
  const hasGroup = groupLessons.length > 0;
  const videoInOffer = !!introVideoUrl && hasPrivate;
  const pastTrial = offerings?.trialState === "done" || !!offerings?.activePackageId;
  const teacherRef = { slug: teacherSlug };

  const video = introVideoUrl && (
    <video
      className={styles.introVideo}
      src={introVideoUrl}
      controls
      preload="metadata"
      playsInline
      aria-label={`Intro video from ${teacherName}`}
    />
  );

  return (
    <section id="live" className={`${styles.root} ${className ?? ""}`} aria-labelledby="live-teaching-heading">
      <h2 id="live-teaching-heading" className={titleClassName ?? styles.title}>
        Learn live with {teacherName}
      </h2>

      {video && !videoInOffer && <div className={styles.intro}>{video}</div>}

      <div className={`${styles.grid} ${hasPrivate && hasGroup && !videoInOffer ? styles.gridTwo : ""}`}>
        {hasPrivate && prices && (
          <div className={`${styles.offer} ${videoInOffer ? styles.offerWithVideo : ""}`}>
            {videoInOffer && <div className={styles.offerVideo}>{video}</div>}

            <div className={styles.offerBody}>
              <div className={styles.panelHead}>
                <span className={styles.panelIcon} aria-hidden="true">
                  <Video size={18} />
                </span>
                <div>
                  <h3 className={styles.panelTitle}>1:1 video classes</h3>
                  <p className={styles.panelText}>Just you and {teacherName}, at a time that suits you.</p>
                </div>
              </div>

              <ul className={styles.options}>
                {durations.map((d) => {
                  const trial = trialPriceFor(prices, d.durationMinutes as LiveClassMinutes);
                  const showTrial = !pastTrial && trial !== d.price;
                  return (
                    <li key={d.durationMinutes}>
                      <Link to={liveBookingPath(teacherRef, d.durationMinutes)} className={styles.option}>
                        <span className={styles.optionLength}>
                          <Clock size={15} aria-hidden="true" />
                          <span className={styles.optionName}>{classLengthName(d.durationMinutes)}</span>
                          <span className={styles.optionMins}>{d.durationMinutes} min</span>
                        </span>
                        <span className={styles.optionPrice}>
                          {formatPrice(showTrial ? trial : d.price)}
                          <span className={styles.optionUnit}>{showTrial ? "trial" : "a class"}</span>
                        </span>
                        {showTrial && <span className={styles.optionThen}>Then {formatPrice(d.price)} a class</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div className={styles.panelFoot}>
                <p className={styles.panelNote}>
                  <CalendarDays size={15} aria-hidden="true" />
                  1 to 6 classes a week, booked 4 weeks at a time.
                </p>
                <Link to={liveBookingPath(teacherRef)} className={styles.cta}>
                  {pastTrial ? "Book classes" : "Book trial session"} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {hasGroup && (
          <div className={`${styles.panel} ${styles.panelGroup}`}>
            <div className={styles.panelHead}>
              <span className={styles.panelIcon} aria-hidden="true">
                <Users size={18} />
              </span>
              <div>
                <h3 className={styles.panelTitle}>Live courses</h3>
                <p className={styles.panelText}>A full batch of live classes with a syllabus and a timetable.</p>
              </div>
            </div>

            <ul className={styles.lessons}>
              {groupLessons.map((course, i) => {
                const seatsLeft = Math.max(course.seatLimit - course.enrolledCount, 0);
                return (
                  <li key={course.id}>
                    <Link to={liveCoursePath(course.slug)} className={styles.lesson}>
                      {course.startsOn && <LiveSessionDateTile date={course.startsOn} tone={TONES[i % TONES.length]} />}
                      <span className={styles.lessonBody}>
                        <span className={styles.lessonTitle}>{course.title}</span>
                        <span className={styles.lessonMeta}>
                          {course.startsOn ? `Starts ${formatIstDate(course.startsOn)} · ` : ""}
                          {course.classCount} classes &middot; {seatsLeft > 0 ? `${seatsLeft} seats left` : "Full"}
                        </span>
                      </span>
                      <span className={styles.lessonPrice}>{formatPrice(course.price)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link to={LIVE_COURSE_LIST_PATH} className={styles.moreLink}>
              All live courses <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
};
