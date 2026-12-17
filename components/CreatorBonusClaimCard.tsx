import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { Gift, Newspaper, Sparkles } from "lucide-react";
import { useCreatorBonusCheck } from "../helpers/useCreatorBonus";
import { usePublishesWithoutReview } from "../helpers/usePublishesWithoutReview";
import {
  formatRupees,
  videoReasonText,
  type CampaignContentType,
  type ExamBonusOption,
} from "../helpers/teacherCampaignRules";
import type { OutputType as CheckOutput } from "../endpoints/teacher/creator-bonus/check_GET.schema";
import { productDetailsHref, type ProductDetailKey } from "../helpers/bonusProductDetails";
import styles from "./CreatorBonusClaimCard.module.css";

const MAX_LISTED_VIDEOS = 4;

interface CreatorBonusClaimCardProps {
  type: CampaignContentType;
  id: number;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Sitting on a brand or panel block: the claim card turns white so it does not melt into it, and the plain notes take the panel's ink. */
  onBrand?: boolean;
  className?: string;
  /** Test series: the Exam Bonus picked in place of the Creator Bonus, if any. */
  examCampaignId?: number | null;
  onExamCampaignChange?: (campaignId: number | null) => void;
  /** Opens a missing product detail on the same page. Without it, each one links to the details form. */
  onFixDetail?: (key: ProductDetailKey) => void;
}

const formatEndDate = (date: Date) =>
  new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

type ExamOfferProps = {
  option: ExamBonusOption;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  onBrand?: boolean;
  publishesDirectly: boolean;
  /** The Creator Bonus is on too, so this card stands in for it. */
  replacesCreator: boolean;
};

const ExamOffer: React.FC<ExamOfferProps> = ({ option, checked, onCheckedChange, disabled, onBrand, publishesDirectly, replacesCreator }) => {
  const amount = formatRupees(option.amount);
  return (
    <label className={`${styles.card} ${styles.claimable} ${onBrand ? styles.onBrand : ""} ${checked ? styles.checked : ""}`}>
      <span className={styles.blob} aria-hidden="true">
        <Newspaper size={20} />
      </span>
      <span className={styles.body}>
        <span className={styles.title}>Claim the {amount} {option.title}</span>
        <span className={styles.slots}>
          {option.slotsLeft} of {option.totalSlots} slots left · ends {formatEndDate(option.endsAt)}
        </span>
        <span className={styles.text}>
          {replacesCreator && "Replaces the Creator Bonus. "}
          Paid only for high quality work.
          {publishesDirectly && " Claiming sends it for review first."}
        </span>
        <span className={styles.tick}>
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onCheckedChange(event.target.checked)}
          />
          <span>Claim {amount}</span>
        </span>
      </span>
    </label>
  );
};

/*
 * The bonus opt-in shown next to "Submit for review" (or "Publish"). A claim
 * always goes through review, even for an admin. When the item
 * qualifies the teacher ticks it to claim the bonus with this submission; when it
 * does not yet, it shows how far the item has to go and which product details
 * are still to fill in. A test series tagged with an
 * exam in a running Exam Bonus also gets one card per campaign, and the ticks
 * rule each other out because a series earns one bonus. Renders nothing while no
 * campaign is running.
 */
export const CreatorBonusClaimCard: React.FC<CreatorBonusClaimCardProps> = ({
  type,
  id,
  checked,
  onCheckedChange,
  disabled,
  onBrand,
  className,
  examCampaignId,
  onExamCampaignChange,
  onFixDetail,
}) => {
  const { data } = useCreatorBonusCheck(type, id);
  const publishesDirectly = usePublishesWithoutReview();
  const examOptions = data?.examOptions ?? [];
  const pickGone =
    examCampaignId != null && !!data && !examOptions.some((o) => o.campaignId === examCampaignId && o.canClaim);

  // A slot can go, or the campaign can end, while this page sits open.
  useEffect(() => {
    if (pickGone) onExamCampaignChange?.(null);
  }, [pickGone, onExamCampaignChange]);

  // An edit can make the item stop qualifying after the tick, and then the tick box is gone.
  const claimGone = checked && !!data && !(data.active && data.canClaim);
  useEffect(() => {
    if (claimGone) onCheckedChange(false);
  }, [claimGone, onCheckedChange]);

  if (!data) return null;

  const creatorOffer = data.active ? (
    <CreatorOffer
      type={type}
      id={id}
      data={data}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      onBrand={onBrand}
      className={examOptions.length === 0 ? className : undefined}
      publishesDirectly={publishesDirectly}
      onFixDetail={onFixDetail}
    />
  ) : null;
  if (examOptions.length === 0) return creatorOffer;

  const creatorReason = data.active ? data.reason : null;
  const open = examOptions.filter((o) => o.canClaim);
  const closed = examOptions.filter((o) => !o.canClaim && o.reason !== creatorReason);

  return (
    <div className={`${styles.stack} ${className ?? ""}`}>
      {open.map((option) => (
        <ExamOffer
          key={option.campaignId}
          option={option}
          checked={examCampaignId === option.campaignId}
          onCheckedChange={(on) => onExamCampaignChange?.(on ? option.campaignId : null)}
          disabled={disabled}
          onBrand={onBrand}
          publishesDirectly={publishesDirectly}
          replacesCreator={data.active}
        />
      ))}
      {closed.map((option) => (
        <p key={option.campaignId} className={`${styles.quiet} ${onBrand ? styles.quietOnBrand : ""}`}>
          <Newspaper size={14} aria-hidden="true" />
          <span>
            {option.title}: {option.reason}
            {option.missingDetails.length > 0 && (
              <>
                {" "}
                <Link to={productDetailsHref(type, id, option.missingDetails[0].key)} className={styles.link}>
                  Complete the details
                </Link>
              </>
            )}
          </span>
        </p>
      ))}
      {creatorOffer}
    </div>
  );
};

type CreatorOfferProps = {
  type: CampaignContentType;
  id: number;
  data: Extract<CheckOutput, { active: true }>;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  onBrand?: boolean;
  className?: string;
  publishesDirectly: boolean;
  onFixDetail?: (key: ProductDetailKey) => void;
};

const CreatorOffer: React.FC<CreatorOfferProps> = ({
  type,
  id,
  data,
  checked,
  onCheckedChange,
  disabled,
  onBrand,
  className,
  publishesDirectly,
  onFixDetail,
}) => {
  const amount = formatRupees(data.amount);

  if (data.canClaim) {
    return (
      <label
        className={`${styles.card} ${styles.claimable} ${onBrand ? styles.onBrand : ""} ${checked ? styles.checked : ""} ${className ?? ""}`}
      >
        <span className={styles.blob} aria-hidden="true">
          <Gift size={20} />
        </span>
        <span className={styles.body}>
          <span className={styles.title}>Claim the {amount} {data.title}</span>
          <span className={styles.text}>
            Paid only for high quality work.
            {publishesDirectly && " Claiming sends it for review first."}
          </span>
          <span className={styles.tick}>
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={(event) => onCheckedChange(event.target.checked)}
            />
            <span>Claim {amount}</span>
          </span>
        </span>
      </label>
    );
  }

  const { missingDetails } = data;
  if (missingDetails.length > 0 || (data.progress && data.progress.some((p) => p.have < p.need))) {
    const uncounted = (data.videos ?? []).filter((v) => !v.counted);
    return (
      <div className={`${styles.card} ${styles.building} ${className ?? ""}`}>
        <span className={`${styles.blob} ${styles.blobButter}`} aria-hidden="true">
          <Sparkles size={18} />
        </span>
        <span className={styles.body}>
          <span className={styles.title}>Unlock the {amount} {data.title}</span>
          {missingDetails.length > 0 && (
            <div className={styles.details}>
              <span className={styles.uncountedHead}>Complete the product details first</span>
              <ul className={styles.detailList}>
                {missingDetails.map(({ key, label }) => (
                  <li key={key}>
                    {onFixDetail ? (
                      <button type="button" className={styles.detailFix} onClick={() => onFixDetail(key)}>
                        {label}
                      </button>
                    ) : (
                      <Link to={productDetailsHref(type, id, key)} className={styles.detailFix}>
                        {label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <span className={styles.meters}>
            {(data.progress ?? []).map((p) => (
              <span key={p.label} className={styles.meter}>
                <span className={styles.meterLabel}>
                  {Math.min(p.have, p.need).toLocaleString("en-IN")} / {p.need.toLocaleString("en-IN")} {p.label}
                </span>
                <span className={styles.meterTrack}>
                  <span className={styles.meterFill} style={{ width: `${Math.min(100, (p.have / p.need) * 100)}%` }} />
                </span>
              </span>
            ))}
          </span>
          {uncounted.length > 0 && (
            <span className={styles.uncounted}>
              <span className={styles.uncountedHead}>
                {uncounted.length} {uncounted.length === 1 ? "video does" : "videos do"} not count yet
              </span>
              <ul className={styles.uncountedList}>
                {uncounted.slice(0, MAX_LISTED_VIDEOS).map((v, i) => (
                  <li key={i}>
                    <span className={styles.videoTitle}>{v.title}</span>
                    <span className={styles.videoReason}>{videoReasonText(v.reason!, data.minMinutesPerVideo)}</span>
                  </li>
                ))}
              </ul>
              {uncounted.length > MAX_LISTED_VIDEOS && (
                <span className={styles.more}>and {uncounted.length - MAX_LISTED_VIDEOS} more</span>
              )}
            </span>
          )}
          <Link to="/teacher/creator-bonus" className={styles.link}>
            How the Creator Bonus works
          </Link>
        </span>
      </div>
    );
  }

  return (
    <p className={`${styles.quiet} ${onBrand ? styles.quietOnBrand : ""} ${className ?? ""}`}>
      <Gift size={14} aria-hidden="true" />
      <span>
        {data.reason}{" "}
        <Link to="/teacher/creator-bonus" className={styles.link}>
          See your Creator Bonus
        </Link>
      </span>
    </p>
  );
};