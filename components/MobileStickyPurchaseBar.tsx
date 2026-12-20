import React from 'react';
import { startServerCheckout } from '../helpers/cashfreeCheckout';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../helpers/useAuth';
import { CART_QUERY_KEY } from '../helpers/useCartQuery';
import { useFreeEnrollmentMutation } from '../helpers/useFreeEnrollmentMutation';
import { useCourseEnrollment } from '../helpers/useCourseEnrollment';
import { usePurchaseBundleMutation } from '../helpers/useStudentBundles';
import { usePurchaseDetailsGate } from '../helpers/usePurchaseDetailsGate';
import { getBundleRedirectUrl } from '../endpoints/payment/payu/bundle-redirect_GET.schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { postShopEnrollFree } from '../endpoints/shop/enroll-free_POST.schema';
import { STUDENT_PURCHASES_QUERY_KEY } from '../helpers/useShopQuery';
import { toast } from 'sonner';
import { Button } from './Button';
import { coursePriceView, formatOfferInr, type CourseCouponOffer } from '../helpers/courseCouponOffer';
import { trackFunnelEvent } from '../helpers/trackFunnelEvent';
import { useItemCartActions } from '../helpers/useItemCartActions';
import { selectedPlan, useChosenAccessPlan, useItemAccessPlans } from '../helpers/useItemAccessPlans';
import { accessPlanDiscount } from '../helpers/accessPlans';
import styles from './MobileStickyPurchaseBar.module.css';

export type ProductData = 
  | { type: 'test'; id: number; price: number; discountPrice: number | null; isEnrolled: boolean }
  | { type: 'course'; id: number; price: number; discountPrice?: number | null; couponOffer?: CourseCouponOffer | null; isEnrolled: boolean }
  | { type: 'digitalProduct'; id: number; price: number; discountPrice?: number | null; couponOffer?: CourseCouponOffer | null; isEnrolled: boolean }
  | { type: 'bundle'; id: number; price: number; originalPrice?: number; isEnrolled: boolean; slug?: string; promoCodeId?: number | null; useTcoins?: boolean; planId?: number | null }
  | { type: 'liveTest'; id: number; price: number; isEnrolled: boolean; canEnroll?: boolean };

interface MobileStickyPurchaseBarProps {
  product: ProductData;
  isVisible: boolean;
  /** A signed-out visitor buying a paid bundle: the bundle page runs the OTP popup and the payment. */
  onGuestBundleBuy?: () => void;
}

const FUNNEL_ENTITY = {
  test: "mock_test",
  course: "course",
  digitalProduct: "digital_product",
  bundle: "bundle",
  liveTest: "live_test",
} as const;

const PLAN_KIND = { test: 'mock_test', course: 'course', digitalProduct: 'digital_product' } as const;

export const MobileStickyPurchaseBar: React.FC<MobileStickyPurchaseBarProps> = ({
  product,
  isVisible,
  onGuestBundleBuy,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { authState } = useAuth();
  const queryClient = useQueryClient();
  
  // Live tests never go through the cart.
  const cartKind = product.type === 'liveTest' || Number(product.price) === 0 ? null : product.type;
  const cartActions = useItemCartActions(cartKind ?? 'test', cartKind ? product.id : null, 'mobile_bar');

  // Bundles price their plan in the parent; cart items pick it up here.
  const planKind = product.type === 'test' || product.type === 'course' || product.type === 'digitalProduct' ? PLAN_KIND[product.type] : null;
  const { data: planData } = useItemAccessPlans(planKind ?? 'mock_test', planKind && Number(product.price) > 0 ? product.id : null);
  const [chosenPlanId] = useChosenAccessPlan(planKind ?? 'mock_test', planKind ? product.id : null);
  const plans = planKind ? planData?.plans ?? [] : [];
  const plan = plans.length > 1 ? selectedPlan(plans, chosenPlanId) : null;

  // Test enrollment
  const freeTestEnrollmentMutation = useFreeEnrollmentMutation();
  
  // Course enrollment
  const { enrollFreeMutation: freeCourseEnrollmentMutation } = useCourseEnrollment();

  // Bundle enrollment
  const bundlePurchaseMutation = usePurchaseBundleMutation();
  const ensurePurchaseDetails = usePurchaseDetailsGate();

  // Digital product free enrollment
  const freeDigitalProductEnrollmentMutation = useMutation({
    mutationFn: postShopEnrollFree,
    onSuccess: (data) => {
      toast.success(data.message || "Successfully enrolled!");
      queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STUDENT_PURCHASES_QUERY_KEY });
    },
    onError: (error) => {
      const errorMessage = error instanceof Error ? error.message : "Failed to enroll.";
      toast.error(errorMessage);
    }
  });
  
  // Don't show sticky bar for teachers
  if (authState.type === 'authenticated' && authState.user.role === 'teacher') {
    return null;
  }
  
  const isEnrolled = product.isEnrolled;
  const isFree = Number(product.price) === 0;

  const handleBuyNow = async () => {
    // Paid tests, courses and notes are paid for from the cart, with no account needed until then.
    if (planKind && !isFree) {
      cartActions.buy();
      return;
    }
    if (!product.isEnrolled) {
      trackFunnelEvent("add_to_cart_click", { entity: FUNNEL_ENTITY[product.type], id: product.id }, { signedIn: authState.type === "authenticated", action: Number(product.price) === 0 ? "enroll_free" : "buy_now", from: "mobile_bar" });
    }
    if (authState.type !== 'authenticated' && product.type === 'bundle' && !isFree && onGuestBundleBuy) {
      onGuestBundleBuy();
      return;
    }
    if (authState.type !== 'authenticated') {
      toast.error(isFree ? 'Please log in to start' : 'Please log in to purchase');
      const currentPath = location.pathname + location.search;
      navigate(`/login?redirectTo=${encodeURIComponent(currentPath)}`);
      return;
    }

    if (isFree) {
      try {
        if (product.type === 'test') {
          await freeTestEnrollmentMutation.mutateAsync({ mockTestId: product.id });
          navigate('/student/dashboard');
        } else if (product.type === 'course') {
          await freeCourseEnrollmentMutation.mutateAsync({ courseId: product.id });
          toast.success("Successfully enrolled in the course!");
          navigate('/student/courses');
        } else if (product.type === 'digitalProduct') {
           await freeDigitalProductEnrollmentMutation.mutateAsync({ digitalProductId: product.id });
           navigate('/student/shop');
        } else if (product.type === 'bundle') {
          await bundlePurchaseMutation.mutateAsync({ bundleId: product.id });
          toast.success("Successfully enrolled in the bundle!");
          queryClient.invalidateQueries({ queryKey: ['public', 'bundles'] });
          navigate('/student/dashboard');
        } else if (product.type === 'liveTest') {
          // Handled elsewhere if applicable
        }
      } catch (error) {
        console.error(`Failed to enroll in free ${product.type}:`, error);
        toast.error("Failed to enroll. Please try again.");
      }
    } else if (product.type === 'bundle') {
      if (!(await ensurePurchaseDetails())) return;
      startServerCheckout(getBundleRedirectUrl(product.id, product.promoCodeId, product.useTcoins, product.planId)).catch((err) => {
        toast.error(err instanceof Error ? err.message : 'The payment was not completed.');
      });
    }
  };
  
  let displayPrice = product.price;
  let formattedOriginalPrice: string | null = null;
  let discountPercentage = 0;

  const takesAutoOffer = product.type === 'course' || product.type === 'digitalProduct';
  if (plan && plan.id !== null && !isFree) {
    const discounted = accessPlanDiscount(plan);
    displayPrice = discounted ?? plan.price;
    if (discounted !== null) {
      formattedOriginalPrice = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 }).format(plan.price);
      discountPercentage = Math.round(((plan.price - discounted) / plan.price) * 100);
    }
  } else if (takesAutoOffer && !isFree) {
    const view = coursePriceView(product.price, product.discountPrice, product.couponOffer);
    displayPrice = view.finalPrice;
    formattedOriginalPrice = view.originalPrice !== null ? formatOfferInr(view.originalPrice) : null;
    discountPercentage = view.percentOff;
  } else if (product.type === 'bundle' && product.originalPrice !== undefined && product.originalPrice > product.price && !isFree) {
    displayPrice = product.price;
    formattedOriginalPrice = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
      }).format(Number(product.originalPrice));
    discountPercentage = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
  } else if (
    (product.type === 'test' || product.type === 'course' || product.type === 'digitalProduct') &&
    product.discountPrice != null &&
    product.discountPrice > 0 &&
    product.discountPrice < product.price &&
    !isFree
  ) {
    displayPrice = product.discountPrice;
    formattedOriginalPrice = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 0,
      }).format(Number(product.price));
    discountPercentage = Math.round(((product.price - product.discountPrice) / product.price) * 100);
  }

  const formattedPrice = isFree
    ? "Free"
    : takesAutoOffer
      ? formatOfferInr(Number(displayPrice))
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          minimumFractionDigits: 0,
        }).format(Number(displayPrice));

  // Determine loading state based on product type
  const isEnrollmentPending = product.type === 'test' 
    ? freeTestEnrollmentMutation.isPending 
    : (product.type === 'course' ? freeCourseEnrollmentMutation.isPending 
    : (product.type === 'digitalProduct' ? freeDigitalProductEnrollmentMutation.isPending 
    : (product.type === 'bundle' ? bundlePurchaseMutation.isPending : false)));

  const isPending = isFree ? isEnrollmentPending : cartActions.isBuying;

  return (
    <div className={`${styles.stickyBar} ${isVisible ? styles.visible : ''} ${isEnrolled ? styles.enrolled : ''}`}>
      <div className={styles.content}>
        {isEnrolled ? (
          <Button
            size="md"
            className={styles.enrolledButton}
            onClick={() => {
              if (product.type === 'course') navigate('/student/courses');
              else if (product.type === 'digitalProduct') navigate('/student/shop');
              else navigate('/student/dashboard');
            }}
          >
            {product.type === 'course' ? 'Go to Course' : (product.type === 'digitalProduct' ? 'View Purchases' : 'View My Tests')}
          </Button>
        ) : (
          <>
            <div className={styles.priceSection}>
              <div className={styles.priceRow}>
                <span className={styles.currentPrice}>{formattedPrice}</span>
                {formattedOriginalPrice && (
                  <>
                    <span className={styles.originalPrice}>{formattedOriginalPrice}</span>
                    <span className={styles.discount}>{discountPercentage}% off</span>
                  </>
                )}
              </div>
            </div>
            {cartKind && (
              <Button
                size="md"
                className={`${styles.pill} ${styles.inkPill}`}
                onClick={cartActions.add}
                disabled={cartActions.isAdding || cartActions.isBuying}
              >
                {cartActions.label}
              </Button>
            )}
            <Button
              size="md"
              variant={cartKind ? 'outline' : 'primary'}
              className={cartKind ? `${styles.pill} ${styles.plainPill}` : `${styles.buyButton} ${styles.pill} ${styles.inkPill}`}
              onClick={handleBuyNow}
              disabled={isPending || cartActions.isAdding}
            >
              {isFree 
                ? (isPending ? 'Starting...' : 'Start Free')
                : (isPending ? 'Processing...' : 'Buy Now')
              }
            </Button>
          </>
        )}
      </div>
    </div>
  );
};