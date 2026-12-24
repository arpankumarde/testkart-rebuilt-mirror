import { TeacherBadge, TeacherBadgeAvatar } from "./TeacherBadge";
import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { Star } from "lucide-react";
import { Skeleton } from "./Skeleton";
import { Avatar, AvatarImage, AvatarFallback } from "./Avatar";
import { VerifiedBadge } from "./VerifiedBadge";
import styles from "./HomepageContentSection.module.css";

interface TeacherProductCardProps {
  link: string;
  teacherName: string;
  teacherAvatarUrl: string | null;
  teacherTagline: string | null;
  teacherYearsOfExperience: number | null;
  teacherSlug: string | null;
  teacherIsVerified: boolean;
  productTitle: string;
  // Usually plain text ("12 pages"); a node lets a caller add a chip, e.g.
  // the bundle card's green "Save X%".
  stats?: React.ReactNode;
  // With both omitted no thumbnail area renders. A study-notes card passes
  // only its own thumbnailUrl, never a placeholder (see Placeholder.NOTE).
  thumbnailUrl?: string | null;
  placeholderUrl?: string;
  priceLabel?: string;
  // List price shown struck through beside priceLabel when a discount applies.
  originalPriceLabel?: string;
  isFree?: boolean;
  // "25% OFF" when a teacher's automatic course offer sets the price.
  offerLabel?: string;
  examName?: string | null;
}

export function TeacherProductCard({
  link,
  teacherName,
  teacherAvatarUrl,
  teacherTagline,
  teacherYearsOfExperience,
  teacherSlug,
  teacherIsVerified,
  productTitle,
  stats,
  thumbnailUrl,
  placeholderUrl,
  priceLabel,
  originalPriceLabel,
  isFree,
  offerLabel,
}: TeacherProductCardProps) {
  const navigate = useNavigate();

  const handleTeacherClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (teacherSlug) {
      navigate(`/expert/${teacherSlug}`);
    }
  };

  const getInitials = (name: string) => {
    return name.substring(0, 2).toUpperCase();
  };

    // Credentials hidden by design - only show teacher name and exam name

  return (
    <Link to={link} className={styles.productCard}>
      <div className={styles.cardHeader}>
        <div 
          className={styles.teacherInfo} 
          onClick={handleTeacherClick}
          role="button"
          tabIndex={0}
        >
          <TeacherBadgeAvatar slug={teacherSlug}>
            <Avatar className={styles.avatar}>
              {teacherAvatarUrl && <AvatarImage src={teacherAvatarUrl} alt={teacherName} />}
              <AvatarFallback>{getInitials(teacherName)}</AvatarFallback>
            </Avatar>
          </TeacherBadgeAvatar>
          <div className={styles.teacherDetails}>
            <div className={styles.teacherNameWrapper}>
              <span className={styles.teacherName}>{teacherName}</span>
              <VerifiedBadge isVerified={teacherIsVerified} size="sm" />
            </div>
            <TeacherBadge onAvatar slug={teacherSlug} />
          </div>
        </div>
      </div>
      <div className={styles.cardBody}>
        <h3 className={styles.productTitle}>{productTitle}</h3>
        {(thumbnailUrl || placeholderUrl) && (
          <div className={styles.thumbnailWrapper}>
            {thumbnailUrl ? (
              <img src={thumbnailUrl} alt="" className={styles.thumbnail} loading="lazy" />
            ) : (
              <img src={placeholderUrl} alt="" className={styles.thumbnail} loading="lazy" />
            )}
          </div>
        )}
        <p className={styles.productStats}>
          <span className={styles.statsText}>{stats}</span>
          {priceLabel && (
            <span className={styles.priceGroup}>
              {originalPriceLabel && <s className={styles.originalPrice}>{originalPriceLabel}</s>}
              <span className={`${styles.priceTag} ${isFree ? styles.priceTagFree : styles.priceTagPaid}`}>
                {priceLabel}
              </span>
              {offerLabel && <span className={styles.offerBadge}>{offerLabel}</span>}
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}

export function hasRating(rating: number | null | undefined): rating is number {
  return rating != null && rating > 0;
}

export function RatingStat({ rating, reviewsCount = 0 }: { rating: number | null | undefined; reviewsCount?: number }) {
  if (!hasRating(rating)) {
    return null;
  }
  const value = Number(rating).toFixed(1);
  const countLabel = `${reviewsCount.toLocaleString("en-IN")} ${reviewsCount === 1 ? "rating" : "ratings"}`;
  return (
    <span className={styles.ratingStat} aria-label={`Rated ${value} out of 5 from ${countLabel}`}>
      <Star className={styles.ratingStar} fill="currentColor" aria-hidden="true" />
      <span className={styles.ratingValue}>{value}</span>
      {reviewsCount > 0 && <span aria-hidden="true">({reviewsCount.toLocaleString("en-IN")})</span>}
    </span>
  );
}

interface HomepageContentSectionProps {
  title: string;
  viewAllLink?: string;
  items: any[];
  renderCard: (item: any, index: number) => React.ReactNode;
  isLoading?: boolean;
  // Caps the grid at two full rows per breakpoint (phones keep four cards).
  twoRows?: boolean;
  // Cards are ExpertResourceCards (the /study-notes hub card): the grid follows the hub grid.
  resourceCards?: boolean;
  /** Optional Testkart showcase panel used only by the homepage's top mock tests. */
  showcase?: "pine";
}

export function HomepageContentSection({
  title,
  viewAllLink,
  items,
  renderCard,
  isLoading = false,
  twoRows = false,
  resourceCards = false,
  showcase,
}: HomepageContentSectionProps) {

  if (!isLoading && (!items || items.length === 0)) {
    return null;
  }

  return (
    <div className={`${styles.section} ${showcase ? `${styles.showcase} ${styles.showcasePine}` : ""}`}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {viewAllLink && (
          <Link to={viewAllLink} className={styles.viewAllLink}>
            View all &rarr;
          </Link>
        )}
      </div>

      <div className={`${styles.gridContainer} ${twoRows ? styles.twoRows : ""} ${resourceCards ? styles.resourceGrid : ""}`}>
        {isLoading
          ? Array.from({ length: showcase ? 4 : 8 }).map((_, i) => (
              <div key={`skeleton-${i}`} className={styles.skeletonCard}>
                <div className={styles.cardHeader}>
                  <Skeleton className={styles.skeletonAvatar} />
                  <div className={styles.skeletonTeacherDetails}>
                    <Skeleton className={styles.skeletonTeacherName} />
                    <Skeleton className={styles.skeletonTeacherCredentials} />
                  </div>
                </div>
                <div className={styles.cardBody}>
                  <Skeleton className={styles.skeletonProductTitle} />
                  <Skeleton className={styles.skeletonThumbnail} />
                  <Skeleton className={styles.skeletonProductStats} />
                </div>
              </div>
            ))
          : items.map((item, index) =>
              resourceCards ? (
                // No wrapper: ExpertResourceCard cycles its pastel by its position in the grid.
                <React.Fragment key={index}>{renderCard(item, index)}</React.Fragment>
              ) : (
                <div key={index} className={styles.cardWrapper}>
                  {renderCard(item, index)}
                </div>
              ),
            )}
      </div>
    </div>
  );
}