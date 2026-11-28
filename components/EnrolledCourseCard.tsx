import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PlayCircle, Star, CheckCircle } from 'lucide-react';
import { Badge } from './Badge';
import { Progress } from './Progress';
import { ReviewDialog } from './ReviewDialog';
import { VideoPreview } from './VideoPreview';
import { Placeholder } from '../helpers/placeholderImages';
import { courseReturnState } from '../helpers/courseReturnTarget';
import type { EnrolledCourse } from '../endpoints/student/enrolled-courses_GET.schema';
import { AccessEndsNote } from './AccessEndsNote';
import styles from './EnrolledCourseCard.module.css';

interface EnrolledCourseCardProps {
  course: EnrolledCourse;
  className?: string;
}

const getCourseStatus = (
  completionPercentage: number
): { label: string; action: string; variant: 'success' | 'warning' | 'outline'; accentVar: string } => {
  if (completionPercentage >= 100) {
    return { label: 'Completed', action: 'Watch again', variant: 'success', accentVar: 'var(--success)' };
  }
  if (completionPercentage > 0) {
    return { label: 'In progress', action: 'Continue', variant: 'warning', accentVar: 'var(--warning)' };
  }
  return { label: 'Not started', action: 'Start course', variant: 'outline', accentVar: 'var(--border)' };
};

export const EnrolledCourseCard: React.FC<EnrolledCourseCardProps> = ({ course, className }) => {
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const coursePlayerUrl = `/student/courses/${course.id}`;
  const returnState = courseReturnState(useLocation());
  const courseStatus = getCourseStatus(course.completionPercentage);

  return (
    <div
      className={`${styles.card} ${className || ''}`}
      style={{ '--card-accent': courseStatus.accentVar } as React.CSSProperties}
    >
      <Link to={coursePlayerUrl} state={returnState} className={styles.cardLink}>
        <div className={styles.thumbnailWrapper}>
          <VideoPreview
            videoUrl={course.introVideoUrl}
            thumbnailUrl={course.thumbnailImageUrl || Placeholder.COURSE}
            title={course.title}
            className={styles.thumbnail}
          />
          <div className={styles.statusBadgeBacking}>
            <Badge variant={courseStatus.variant} className={styles.statusBadge}>
              {courseStatus.label}
            </Badge>
          </div>
        </div>
      </Link>

      <div className={styles.cardContent}>
        <div className={styles.titleRow}>
          <Link to={coursePlayerUrl} state={returnState} className={styles.cardLink}>
            <h3 className={styles.title}>{course.title}</h3>
          </Link>
          {!course.hasReviewed ? (
            <button
              type="button"
              className={styles.reviewIconButton}
              onClick={() => setIsReviewOpen(true)}
              aria-label="Write a review"
              title="Write a review"
            >
              <Star size={16} />
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.reviewIconButton} ${styles.reviewIconButtonActive}`}
              onClick={() => setIsReviewOpen(true)}
              aria-label={`Edit your review (${course.reviewRating ?? 0} stars)`}
              title="Edit your review"
            >
              <Star size={16} fill="currentColor" />
            </button>
          )}
        </div>
        <p className={styles.creator}>by {course.teacherName}</p>
        <AccessEndsNote expiresAt={course.accessExpiresAt} renewTo={`/course/${course.slug}`} />

        <div className={styles.progressContainer}>
          <Progress value={course.completionPercentage} className={styles.progressBar} />
          <span className={styles.progressText}>{Math.round(course.completionPercentage)}% done</span>
        </div>
      </div>

      <div className={styles.cardFooter}>
        <Link to={coursePlayerUrl} state={returnState} className={styles.continueButton}>
          <PlayCircle size={18} />
          <span>{courseStatus.action}</span>
        </Link>
      </div>

      <ReviewDialog
        isOpen={isReviewOpen}
        onClose={() => setIsReviewOpen(false)}
        courseId={course.id}
        testPackageTitle={course.title}
        initialRating={course.reviewRating}
        initialReviewText={course.reviewText}
      />
    </div>
  );
};
