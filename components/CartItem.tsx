import React from "react";
import { Link } from "react-router-dom";
import { Trash2, Tag, FileText, CalendarClock } from "lucide-react";
import { Button } from "./Button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./Select";
import { CartItem as CartItemType } from "../endpoints/cart/items_GET.schema";
import { Skeleton } from "./Skeleton";
import { Placeholder } from "../helpers/placeholderImages";
import { formatOfferInr } from "../helpers/courseCouponOffer";
import type { CartItemPricing } from "../helpers/cartItemPricing";
import { useAddToCartMutation } from "../helpers/useCartQuery";
import { accessLengthLabel, accessPlanPrice, formatAccessDate } from "../helpers/accessPlans";
import styles from "./CartItem.module.css";

interface CartItemProps {
  item: CartItemType;
  /** The item's prices from the cart quote; see helpers/cartItemPricing. */
  pricing: CartItemPricing;
  onRemove: (cartItemId: number) => void;
  isRemoving: boolean;
}

const TYPE_LABEL: Record<CartItemType["type"], string> = {
  course: "Course",
  test: "Mock Test",
  digitalProduct: "Notes",
  bundle: "Bundle",
};

export const CartItem: React.FC<CartItemProps> = ({ item, pricing, onRemove, isRemoving }) => {
  const switchPlan = useAddToCartMutation();
  let itemLink: string;
  let teacherName: string | null;
  let thumbnail = item.thumbnailUrl;

  if (item.type === "test") {
    teacherName = item.creatorName;
    // The slug is "examSlug.testSlug" and the page lives at /examSlug/testSlug.
    itemLink = item.slug ? `/${item.slug.replace(".", "/")}` : "/mock-test";
    if (!thumbnail) thumbnail = Placeholder.TEST;
  } else if (item.type === "course") {
    teacherName = item.teacherName;
    itemLink = item.slug ? `/course/${item.slug}` : "/course";
    if (item.thumbnailImageUrl) thumbnail = item.thumbnailImageUrl;
    if (!thumbnail) thumbnail = Placeholder.COURSE;
  } else if (item.type === "bundle") {
    teacherName = item.teacherName;
    itemLink = `/bundles/${item.slug}`;
    if (!thumbnail) thumbnail = Placeholder.BUNDLE;
  } else {
    teacherName = item.teacherName;
    itemLink = item.slug ? `/study-notes/${item.slug}` : "/study-notes";
    // Most study notes have no thumbnail; those get the document icon.
    thumbnail = item.thumbnailUrl || null;
  }

  const hasSaving = pricing.savings > 0;
  const planValue = item.accessPlanId === null ? "main" : String(item.accessPlanId);
  const onPlanChange = (value: string) => {
    const accessPlanId = value === "main" ? null : Number(value);
    if (item.type === "test") switchPlan.mutate({ mockTestId: item.mockTestId, accessPlanId });
    else if (item.type === "course") switchPlan.mutate({ courseId: item.courseId, accessPlanId });
    else if (item.type === "bundle") switchPlan.mutate({ bundleId: item.bundleId, accessPlanId });
    else switchPlan.mutate({ digitalProductId: item.digitalProductId, accessPlanId });
  };

  return (
    <article className={styles.card}>
      <Link to={itemLink} className={styles.imageLink} tabIndex={-1} aria-hidden="true">
        {thumbnail ? (
          <img src={thumbnail} alt="" className={styles.image} loading="lazy" />
        ) : (
          <div className={styles.iconPlaceholder}>
            <FileText size={28} />
          </div>
        )}
      </Link>

      <div className={styles.body}>
        <div className={styles.details}>
          <span className={`${styles.typeBadge} ${styles[`type_${item.type}`]}`}>{TYPE_LABEL[item.type]}</span>
          <Link to={itemLink} className={styles.titleLink}>
            <h3 className={styles.title}>{item.title}</h3>
          </Link>
          {teacherName ? <p className={styles.creator}>by {teacherName}</p> : null}
          {item.type === "bundle" ? (
            <p className={styles.creator}>Includes {item.itemCount} {item.itemCount === 1 ? "item" : "items"}</p>
          ) : null}
          {item.plans.length > 1 ? (
            <Select value={planValue} onValueChange={onPlanChange} disabled={switchPlan.isPending}>
              <SelectTrigger className={styles.planTrigger} aria-label="Access period">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {item.plans.map((plan) => (
                  <SelectItem key={plan.id ?? "main"} value={plan.id === null ? "main" : String(plan.id)}>
                    {accessLengthLabel(plan.months)} - {formatOfferInr(accessPlanPrice(plan))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : item.accessMonths !== null ? (
            <p className={styles.access}>
              <CalendarClock size={13} aria-hidden="true" />
              <span>Access for {accessLengthLabel(item.accessMonths)}</span>
            </p>
          ) : null}
          {item.renewsUntil ? (
            <p className={styles.access}>
              <CalendarClock size={13} aria-hidden="true" />
              <span>Adds to your access, which runs until {formatAccessDate(item.renewsUntil)}</span>
            </p>
          ) : null}
          {pricing.teacherDiscount > 0 ? (
            <p className={styles.offer}>
              <Tag size={13} aria-hidden="true" />
              <span>
                {pricing.teacherCode ? <strong>{pricing.teacherCode}</strong> : "Teacher offer"} applied
                {" · "}
                {formatOfferInr(pricing.teacherDiscount)} off
              </span>
            </p>
          ) : null}
        </div>

        <div className={styles.priceBlock}>
          <div className={styles.priceRow}>
            <span className={styles.finalPrice}>{formatOfferInr(pricing.finalPrice)}</span>
            {hasSaving ? <span className={styles.percentBadge}>{pricing.percentOff}% OFF</span> : null}
          </div>
          {hasSaving ? (
            <>
              <span className={styles.originalPrice}>
                <span className={styles.srOnly}>Original price </span>
                {formatOfferInr(pricing.mrp)}
              </span>
              <span className={styles.savings}>You save {formatOfferInr(pricing.savings)}</span>
            </>
          ) : null}
        </div>
      </div>

      <Button
        variant="ghost"
        size="icon-sm"
        className={styles.removeButton}
        onClick={() => onRemove(item.cartItemId)}
        disabled={isRemoving}
        aria-label={`Remove ${item.title} from cart`}
      >
        <Trash2 size={16} />
      </Button>
    </article>
  );
};

export const CartItemSkeleton: React.FC = () => (
  <div className={styles.card}>
    <Skeleton className={styles.imageSkeleton} />
    <div className={styles.body}>
      <div className={styles.details}>
        <Skeleton style={{ width: "4rem", height: "1.125rem", marginBottom: "0.5rem" }} />
        <Skeleton style={{ width: "70%", height: "1.25rem", marginBottom: "0.5rem" }} />
        <Skeleton style={{ width: "40%", height: "1rem" }} />
      </div>
      <Skeleton style={{ width: "6rem", height: "1.5rem" }} />
    </div>
  </div>
);
