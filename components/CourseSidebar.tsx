import React from 'react';
import { CheckCircle, Info, Tag } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../helpers/useAuth';
import { useCourseEnrollment } from '../helpers/useCourseEnrollment';
import { useItemCartActions } from '../helpers/useItemCartActions';
import { Button } from './Button';
import { PurchaseButtons } from './PurchaseButtons';
import { VideoPreview } from './VideoPreview';
import { PurchaseCardTeacher } from './PurchaseCardTeacher';
import { coursePriceView, formatOfferInr, type CourseCouponOffer } from '../helpers/courseCouponOffer';
import { courseReturnState } from '../helpers/courseReturnTarget';
import { trackFunnelEvent } from '../helpers/trackFunnelEvent';
import { AccessPlanPicker, AccessUntil } from './AccessPlanPicker';
import { useCartPlanInput } from '../helpers/useItemAccessPlans';
import styles from './CourseSidebar.module.css';

export type PublicCourseDetails = {
  id: number;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  thumbnailImageUrl: string | null;
  introVideoUrl?: string | null;
  price: number;
  discountPrice?: number | null;
  /** The teacher's automatic offer, priced by the server. */
  couponOffer?: CourseCouponOffer | null;
  level: 'beginner' | 'intermediate' | 'advanced';
  estimatedDurationMinutes: number | null;
  teacher: {
    id: number;
    displayName: string;
    profilePicture: string | null;
    bio?: string | null;
    slug: string;
    isVerified: boolean;
    academyName?: string | null;
  };
  isEnrolled: boolean;
  studentsEnrolled?: number;
  sections?: Array<{ lessons: Array<any> }>;
};

interface CourseSidebarProps {
  course: PublicCourseDetails;
  className?: string;
}

export const CourseSidebar: React.FC<CourseSidebarProps> = ({ 
  course, 
  className 
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { authState } = useAuth();
  
  const isTeacher = authState.type === 'authenticated' && authState.user.role === 'teacher';
  
  const { enrollFreeMutation } = useCourseEnrollment();

  const isFree = course.price === 0;
  const planInput = useCartPlanInput('course', isFree ? null : course.id);
  const cartActions = useItemCartActions('course', isFree ? null : course.id, 'sidebar');

  const handleEnrollFree = async () => {
    trackFunnelEvent("add_to_cart_click", { entity: "course", id: course.id }, { signedIn: authState.type === "authenticated", action: "enroll_free", from: "sidebar" });
    if (authState.type !== 'authenticated') {
      toast.error('Please log in to enroll');
      const currentPath = location.pathname + location.search;
      navigate(`/login?redirectTo=${encodeURIComponent(currentPath)}`);
      return;
    }
    try {
      await enrollFreeMutation.mutateAsync({ courseId: course.id });
      toast.success('Enrolled successfully!');
      navigate(`/student/courses/${course.id}`, { state: courseReturnState(location) });
    } catch (error) {
      console.error('Failed to enroll in free course:', error);
      toast.error('Failed to enroll. Please try again.');
    }
  };

  const onMainPlan = !planInput.multiple || planInput.accessPlanId === null;
  const priceView = coursePriceView(course.price, course.discountPrice, onMainPlan ? course.couponOffer : null);
  const formattedPrice = isFree ? "Free" : formatOfferInr(priceView.finalPrice);
  const formattedOriginalPrice = priceView.originalPrice !== null ? formatOfferInr(priceView.originalPrice) : null;
  const discountPercentage = priceView.percentOff;

  const priceRow = (
    <div className={styles.priceRow}>
      <span className={styles.currentPrice}>{formattedPrice}</span>
      {formattedOriginalPrice && (
        <>
          <span className={styles.originalPrice}>{formattedOriginalPrice}</span>
          {discountPercentage > 0 && <span className={styles.discount}>{discountPercentage}% OFF</span>}
        </>
      )}
    </div>
  );

  return (
    <div className={`${styles.sidebar} ${className || ''}`}>
      <div className={styles.sidebarCard}>
        <div className={styles.media}>
          <div className={styles.mediaFrame}>
            <VideoPreview
              videoUrl={course.introVideoUrl || course.thumbnailUrl}
              thumbnailUrl={course.thumbnailImageUrl}
              title={course.title}
            />
          </div>
        </div>

        <div className={styles.pricingContent}>
          {course.isEnrolled ? (
            <>
              <div className={styles.enrolledBanner}>
                <CheckCircle size={20} />
                <span>You're enrolled in this course</span>
              </div>

              <AccessUntil kind="course" id={course.id} />

              <Button 
                size="lg" 
                className={styles.enrolledCta}
                onClick={() => navigate(`/student/courses/${course.id}`, { state: courseReturnState(location) })}
              >
                Go to My Courses
              </Button>
            </>
          ) : isTeacher ? (
            <>
              <div className={styles.pricing}>{priceRow}</div>
              <div className={styles.teacherInfo}>
                <div className={styles.teacherInfoIcon}>
                  <Info size={24} />
                </div>
                <div className={styles.teacherInfoContent}>
                  <h3 className={styles.teacherInfoTitle}>For Students Only</h3>
                  <p className={styles.teacherInfoText}>
                    This course is designed for students. Teachers cannot enroll in courses.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {!isFree && !planInput.multiple && (
                <div className={styles.pricing}>
                  {priceRow}
                  {priceView.offer && (
                    <p className={styles.offerNote}>
                      <Tag size={14} aria-hidden="true" />
                      <span>
                        Special offer automatically applied: <strong>{priceView.offer.code}</strong> saves{' '}
                        {formatOfferInr(priceView.offer.discountAmount)}
                      </span>
                    </p>
                  )}
                </div>
              )}
              {!isFree && <AccessPlanPicker kind="course" id={course.id} />}
              {!isFree && planInput.multiple && priceView.offer && (
                <p className={styles.offerNote}>
                  <Tag size={14} aria-hidden="true" />
                  <span>
                    Special offer automatically applied: <strong>{priceView.offer.code}</strong> saves{' '}
                    {formatOfferInr(priceView.offer.discountAmount)}
                  </span>
                </p>
              )}

              <div className={styles.ctaButtons}>
                {isFree ? (
                  <Button
                    size="lg"
                    className={styles.primaryCta}
                    onClick={handleEnrollFree}
                    disabled={enrollFreeMutation.isPending}
                  >
                    {enrollFreeMutation.isPending ? 'Enrolling...' : 'Enroll for Free'}
                  </Button>
                ) : (
                  <PurchaseButtons
                    cartLabel={cartActions.label}
                    isAdding={cartActions.isAdding}
                    onAdd={cartActions.add}
                    isBuying={cartActions.isBuying}
                    onBuy={cartActions.buy}
                  />
                )}
              </div>
            </>
          )}
        </div>

        <div className={styles.hostedBy}>
          <PurchaseCardTeacher
            label="Hosted by"
            name={course.teacher.displayName}
            avatarUrl={course.teacher.profilePicture}
            slug={course.teacher.slug}
            isVerified={course.teacher.isVerified}
            academyName={course.teacher.academyName}
          />
        </div>
      </div>
    </div>
  );
};