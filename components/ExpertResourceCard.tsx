import { TeacherBadge, TeacherBadgeAvatar } from "./TeacherBadge";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ClipboardCheck, FileText, MonitorPlay, Package, Radio, Star } from "lucide-react";
import type { ItemPriceProps } from "../helpers/homepageItemUtils";
import { formatStatCount } from "../helpers/teacherProfileStats";
import { Avatar, AvatarFallback, AvatarImage } from "./Avatar";
import { VerifiedBadge } from "./VerifiedBadge";
import styles from "./ExpertResourceCard.module.css";

export type ExpertResourceKind = "course" | "test" | "live" | "notes" | "bundle";

export interface ExpertResourceFact {
  key: string;
  Icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" | "false"; className?: string }>;
  text: string;
}

interface ExpertResourceCardProps {
  to: string;
  kind: ExpertResourceKind;
  title: string;
  thumbnailUrl?: string | null;
  /** Shown only when there are reviews behind it. */
  rating?: number | null;
  ratingsCount?: number;
  /** Short purchase-relevant facts with an icon each; the first two are shown. */
  facts?: ExpertResourceFact[];
  /** Adds a "Live now" marker, for a live test in progress. */
  isLiveNow?: boolean;
  price: ItemPriceProps;
  /** Adds an educator row under the title, for listings that mix teachers. */
  educator?: { slug?:string|null; name: string; avatarUrl: string | null; isVerified: boolean };
}

const initials = (name: string) => name.replace(/^Dr\.?\s+/i, "").trim().substring(0, 2).toUpperCase();

const KINDS: Record<ExpertResourceKind, { label: string; Icon: typeof FileText }> = {
  course: { label: "Course", Icon: MonitorPlay },
  test: { label: "Mock tests", Icon: ClipboardCheck },
  live: { label: "Live test", Icon: Radio },
  notes: { label: "Notes", Icon: FileText },
  bundle: { label: "Bundle", Icon: Package },
};

/**
 * A resource card for the public expert profile, in the same language as the
 * homepage UGC NET resource cards, the pastel accent cycling card by card
 * as on the homepage. The top is the clean thumbnail with the
 * title below, or, with no thumbnail (most study notes), a tinted
 * panel holding a tilted kind icon, the badge, a larger
 * title and a small wave. Then up to two facts, and a footer with the price
 * and an arrow circle. On the educator's own page it has no educator row;
 * listings that mix teachers (the study notes store) pass `educator` to add
 * one under the title, as on the homepage. The whole card is the link.
 */
export const ExpertResourceCard: React.FC<ExpertResourceCardProps> = ({
  to,
  kind,
  title,
  thumbnailUrl,
  rating,
  ratingsCount = 0,
  facts = [],
  isLiveNow = false,
  price,
  educator,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const { label, Icon } = KINDS[kind];
  const showImage = !!thumbnailUrl && !imageFailed;
  const hasRating = rating != null && rating > 0 && ratingsCount > 0;
  const shownFacts = facts.slice(0, hasRating ? 1 : 2);

  const liveChip = isLiveNow && (
    <span className={styles.liveChip}>
      <span className={styles.liveDot} aria-hidden="true" />
      Live now
    </span>
  );

  return (
    <Link to={to} className={`${styles.card} ${educator ? styles.withEducator : ""}`}>
      {showImage ? (
        <span className={styles.media}>
          <img src={thumbnailUrl!} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
          {liveChip && <span className={styles.mediaChips}>{liveChip}</span>}
        </span>
      ) : (
        <span className={styles.cover}>
          <span className={styles.coverTop}>
            <span className={styles.coverIcon} aria-hidden="true">
              <Icon size={18} strokeWidth={2} />
            </span>
            <span className={styles.coverChips}>
              {liveChip}
              <span className={styles.badge}>{label}</span>
            </span>
          </span>
          <svg className={styles.coverDoodle} viewBox="0 0 40 16" aria-hidden="true">
            <path d="M2 10c4-6 8 6 12 0s8 6 12 0 8 6 12 0" />
          </svg>
        </span>
      )}

      <h4 className={`${styles.title} ${showImage ? "" : styles.titleOnCover}`}>{title}</h4>

      {educator && (
        <span className={styles.educator}>
          <TeacherBadgeAvatar slug={educator.slug}>
            <Avatar className={styles.educatorAvatar}>
              {educator.avatarUrl && <AvatarImage src={educator.avatarUrl} alt="" />}
              <AvatarFallback>{initials(educator.name)}</AvatarFallback>
            </Avatar>
          </TeacherBadgeAvatar>
<span style={{display:"inline-flex",flexDirection:"column",minWidth:0,alignItems:"flex-start"}}>
<span style={{display:"inline-flex",alignItems:"center",maxWidth:"100%"}}>
          <span className={styles.educatorName}>{educator.name}</span>
          <VerifiedBadge isVerified={educator.isVerified} size="sm" />
</span>
<TeacherBadge onAvatar slug={educator.slug} />
</span>
        </span>
      )}

      {(hasRating || shownFacts.length > 0) && (
        <span className={styles.meta}>
          {hasRating && (
            <span className={styles.metaItem}>
              <Star size={13} aria-hidden="true" className={styles.star} />
              <span className={styles.ratingValue}>{rating.toFixed(1)}</span>
              <span>({formatStatCount(ratingsCount)})</span>
            </span>
          )}
          {shownFacts.map(({ key, Icon: FactIcon, text }) => (
            <span key={key} className={styles.metaItem}>
              <FactIcon size={13} aria-hidden="true" className={styles.metaIcon} />
              <span className={styles.metaText}>{text}</span>
            </span>
          ))}
        </span>
      )}

      <span className={styles.footer}>
        <span className={styles.priceGroup}>
          {price.originalPriceLabel && <s className={styles.originalPrice}>{price.originalPriceLabel}</s>}
          <span className={price.isFree ? styles.priceFree : styles.price}>{price.priceLabel}</span>
          {price.offerLabel && <span className={styles.offer}>{price.offerLabel}</span>}
        </span>
        <span className={styles.arrow} aria-hidden="true">
          <ArrowRight size={15} />
        </span>
      </span>
    </Link>
  );
};
