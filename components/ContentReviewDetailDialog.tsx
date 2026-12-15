import React from "react";
import { getItemExamNames } from "../helpers/itemExams";
import { courseDiscountPrice } from "../helpers/coursePricing";
import { useAdminAuth } from "../helpers/useAdminAuth";
import { hasAdminModule } from "../helpers/adminPermissions";
import { ADMIN_EDIT_MODULES, adminEditPath, isAdminEditType } from "../helpers/adminContentEdit";
import { adminPreviewPath } from "../helpers/useAdminContentPreview";
import { reviewStatusBadgeVariant, reviewStatusLabel } from "../helpers/contentReviewStatus";
import { PREVIEW_CONTENT_TYPES, PreviewContentType } from "../endpoints/admin/content-preview/details_GET.schema";
import { Dialog } from "./Dialog";
import {
  ConsoleDialogContent,
  ConsoleDialogHeader,
  ConsoleDialogBody,
  ConsoleDialogFooter,
} from "./ConsoleDialog";
import { Badge } from "./Badge";
import { Separator } from "./Separator";
import { Button } from "./Button";
import { AdminPreviewContentLoader } from "./AdminPreviewContent";
import {
  ContentReviewAdminView,
  MockTestMeta,
  CourseMeta,
  DigitalProductMeta,
  CourseBundleMeta,
  LiveTestMeta,
} from "../endpoints/admin/content-reviews/list_GET.schema";
import {
  Bot,
  PenLine,
  User,
  Users,
  ShoppingCart,
  Star,
  Tag,
  Globe,
  CalendarDays,
  FileText,
  BookOpen,
  Package,
  Zap,
  BarChart2,
  ExternalLink,
  Pencil,
  Clock,
  Trophy,
  Layers,
  UserCheck,
  Download,
  Lock,
  Database,
  Server,
} from "lucide-react";
import styles from "./ContentReviewDetailDialog.module.css";

const previewType = (contentType: string): PreviewContentType | null =>
  (PREVIEW_CONTENT_TYPES as readonly string[]).includes(contentType) ? (contentType as PreviewContentType) : null;

export const reviewPreviewPath = (review: { contentType: string; contentId: number }): string | null => {
  const type = previewType(review.contentType);
  return type ? `${adminPreviewPath(type, review.contentId)}?from=reviews` : null;
};

// ─── Formatters ─────────────────────────────────────────────────────────────

const formatNumber = (num: number): string => num.toLocaleString("en-IN");

const formatCurrency = (amount: string | number): string => {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

const formatDate = (date: Date | string | null | undefined): string => {
  if (!date) return "N/A";
  return new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
};

const formatFileSize = (bytes: string | number | null): string => {
  if (bytes === null || bytes === undefined) return "N/A";
  const b = typeof bytes === "string" ? parseInt(bytes, 10) : bytes;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDuration = (minutes: number | null): string => {
  if (!minutes) return "N/A";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

// ─── Type Badge helpers ──────────────────────────────────────────────────────

const contentTypeLabel: Record<string, string> = {
  mock_test: "Test series",
  course: "Course",
  digital_product: "Study notes",
  course_bundle: "Bundle",
  live_test: "Live test",
};

// ─── Shared sub-components ───────────────────────────────────────────────────

const GridItem = ({
  label,
  value,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
}) => (
  <div className={styles.gridItem}>
    <span className={styles.gridLabel}>
      {icon}
      {label}
    </span>
    <span className={styles.gridValue}>{value}</span>
  </div>
);

const RatingDisplay = ({
  rating,
  reviewsCount,
}: {
  rating: string | number | null;
  reviewsCount: number;
}) => {
  if (rating === null || rating === undefined) {
    return <span className={styles.muted}>No ratings yet</span>;
  }
  return (
    <span className={styles.ratingGroup}>
      <span>{Number(rating).toFixed(1)}</span>
      <span className={styles.muted}>
        ({formatNumber(reviewsCount)} reviews)
      </span>
    </span>
  );
};

/* What the student pays, with the list price struck through when a valid discount applies - the same layout the storefront uses. */
const PriceDisplay = ({
  price,
  discountPrice,
  isFree = false,
}: {
  price: string | number;
  discountPrice: string | number | null;
  isFree?: boolean;
}) => {
  const list = typeof price === "string" ? parseFloat(price) : price;
  if (isFree || !(list > 0)) return <Badge variant="secondary">Free</Badge>;
  const discount = courseDiscountPrice(list, discountPrice);
  if (discount === null) {
    return <span className={styles.pricePrimary}>{formatCurrency(list)}</span>;
  }
  const percentOff = Math.round((1 - discount / list) * 100);
  return (
    <span className={styles.priceGroup}>
      <span className={styles.pricePrimary}>{formatCurrency(discount)}</span>
      <s className={styles.priceList} title="List price before discount">
        {formatCurrency(list)}
      </s>
      <span className={styles.priceOff}>{percentOff}% off</span>
    </span>
  );
};

// ─── Content-specific numbers; the contents themselves come from AdminPreviewContent ───

const MockTestDetails = ({ meta }: { meta: MockTestMeta }) => {
  const total =
    meta.questionBankCount + meta.aiQuestionsCount + meta.mcpQuestionsCount + meta.manualQuestionsCount;
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const bankPct = pct(meta.questionBankCount);
  const aiPct = pct(meta.aiQuestionsCount);
  const mcpPct = pct(meta.mcpQuestionsCount);
  // Remainder rather than its own rounded figure, so the four bars always sum to 100%.
  const manualPct = Math.max(0, 100 - bankPct - aiPct - mcpPct);

  return (
    <div className={styles.metaSection}>
      <div className={styles.grid}>
        <GridItem
          label="Language"
          value={meta.language ?? "-"}
          icon={<Globe size={12} />}
        />
        <GridItem
          label="Price"
          value={
            <PriceDisplay
              price={meta.price}
              discountPrice={meta.discountPrice}
              isFree={meta.isFree}
            />
          }
          icon={<Tag size={12} />}
        />
        <GridItem
          label="Free tests"
          value={formatNumber(meta.freeTestsCount)}
          icon={<BookOpen size={12} />}
        />
        <GridItem
          label="Total tests"
          value={formatNumber(meta.totalTests)}
          icon={<FileText size={12} />}
        />
        <GridItem
          label="Total questions"
          value={formatNumber(meta.totalQuestions)}
          icon={<BarChart2 size={12} />}
        />
        <GridItem
          label="Students enrolled"
          value={formatNumber(meta.studentsEnrolled)}
          icon={<Users size={12} />}
        />
        <GridItem
          label="Completed orders"
          value={formatNumber(meta.totalOrders)}
          icon={<ShoppingCart size={12} />}
        />
        <GridItem
          label="Rating"
          value={
            <RatingDisplay
              rating={meta.rating}
              reviewsCount={meta.reviewsCount}
            />
          }
          icon={<Star size={12} />}
        />
      </div>

      {total > 0 && (
        <div className={styles.breakdownSection}>
          <span className={styles.gridLabel}>How the questions were created</span>
          <div className={styles.breakdownBar}>
            {bankPct > 0 && (
              <div
                className={styles.breakdownBarBank}
                style={{ width: `${bankPct}%` }}
                title={`Question bank: ${meta.questionBankCount}`}
              />
            )}
            {aiPct > 0 && (
              <div
                className={styles.breakdownBarAi}
                style={{ width: `${aiPct}%` }}
                title={`AI: ${meta.aiQuestionsCount}`}
              />
            )}
            {mcpPct > 0 && (
              <div
                className={styles.breakdownBarMcp}
                style={{ width: `${mcpPct}%` }}
                title={`MCP: ${meta.mcpQuestionsCount}`}
              />
            )}
            {manualPct > 0 && (
              <div
                className={styles.breakdownBarManual}
                style={{ width: `${manualPct}%` }}
                title={`Manual / upload: ${meta.manualQuestionsCount}`}
              />
            )}
          </div>
          <div className={styles.breakdownLegend}>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchBank}`} aria-hidden="true" />
              <Database size={12} />
              Question bank: {formatNumber(meta.questionBankCount)} ({bankPct}%)
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchAi}`} aria-hidden="true" />
              <Bot size={12} />
              AI: {formatNumber(meta.aiQuestionsCount)} ({aiPct}%)
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchMcp}`} aria-hidden="true" />
              <Server size={12} />
              MCP: {formatNumber(meta.mcpQuestionsCount)} ({mcpPct}%)
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchManual}`} aria-hidden="true" />
              <PenLine size={12} />
              Manual / upload: {formatNumber(meta.manualQuestionsCount)} ({manualPct}%)
            </span>
          </div>
        </div>
      )}

    </div>
  );
};

/* Whether buyers can save the note's PDFs or only read them in the viewer. The only place the dialog shows it. */
const DownloadBadge = ({ allowDownload }: { allowDownload: boolean }) =>
  allowDownload ? (
    <Badge variant="success" className={styles.iconBadge}>
      <Download size={14} aria-hidden="true" />
      Downloads on
    </Badge>
  ) : (
    <Badge variant="outline" className={styles.iconBadge}>
      <Lock size={14} aria-hidden="true" />
      Downloads off
    </Badge>
  );

const DigitalProductDetails = ({ meta }: { meta: DigitalProductMeta }) => (
  <div className={styles.metaSection}>
    <div className={styles.grid}>
      <GridItem
        label="Category"
        value={meta.category ?? "-"}
        icon={<Package size={12} />}
      />
      <GridItem
        label="Language"
        value={meta.language ?? "-"}
        icon={<Globe size={12} />}
      />
      <GridItem
        label="Price"
        value={<PriceDisplay price={meta.price} discountPrice={meta.discountPrice} />}
        icon={<Tag size={12} />}
      />
      <GridItem
        label="Page count"
        value={meta.pageCount !== null ? formatNumber(meta.pageCount) : "-"}
        icon={<FileText size={12} />}
      />
      <GridItem
        label="File size"
        value={formatFileSize(meta.fileSizeBytes)}
        icon={<BarChart2 size={12} />}
      />
      <GridItem
        label="Free preview"
        value={
          meta.previewFilesCount > 0
            ? `${formatNumber(meta.previewPagesTotal)} ${meta.previewPagesTotal === 1 ? "page" : "pages"} across ${meta.previewFilesCount} of ${meta.filesCount} ${meta.filesCount === 1 ? "file" : "files"}`
            : "None"
        }
        icon={<BookOpen size={12} />}
      />
      <GridItem
        label="Total purchases"
        value={formatNumber(meta.totalPurchases)}
        icon={<ShoppingCart size={12} />}
      />
      <GridItem
        label="Rating"
        value={
          <RatingDisplay
            rating={meta.rating}
            reviewsCount={meta.reviewsCount}
          />
        }
        icon={<Star size={12} />}
      />
    </div>
  </div>
);

const CourseDetails = ({ meta }: { meta: CourseMeta }) => (
  <div className={styles.metaSection}>
    <div className={styles.grid}>
      <GridItem
        label="Level"
        value={
          <span className={styles.capitalize}>{meta.level}</span>
        }
        icon={<BarChart2 size={12} />}
      />
      <GridItem
        label="Language"
        value={meta.language ?? "-"}
        icon={<Globe size={12} />}
      />
      <GridItem
        label="Duration"
        value={formatDuration(meta.estimatedDurationMinutes)}
        icon={<Clock size={12} />}
      />
      <GridItem
        label="Price"
        value={<PriceDisplay price={meta.price} discountPrice={meta.discountPrice} />}
        icon={<Tag size={12} />}
      />
      <GridItem
        label="Sections"
        value={formatNumber(meta.sectionsCount)}
        icon={<Layers size={12} />}
      />
      <GridItem
        label="Lessons"
        value={formatNumber(meta.lessonsCount)}
        icon={<BookOpen size={12} />}
      />
      <GridItem
        label="Total purchases"
        value={formatNumber(meta.totalPurchases)}
        icon={<ShoppingCart size={12} />}
      />
      <GridItem
        label="Rating"
        value={
          <RatingDisplay
            rating={meta.rating}
            reviewsCount={meta.reviewsCount}
          />
        }
        icon={<Star size={12} />}
      />
    </div>
  </div>
);

const CourseBundleDetails = ({ meta }: { meta: CourseBundleMeta }) => (
  <div className={styles.metaSection}>
    <div className={styles.grid}>
      <GridItem
        label="Price"
        value={formatCurrency(meta.price)}
        icon={<Tag size={12} />}
      />
      <GridItem
        label="Original price"
        value={formatCurrency(meta.originalPrice)}
        icon={<Tag size={12} />}
      />
      {meta.discountPercentage && (
        <GridItem
          label="Discount"
          value={`${Number(meta.discountPercentage).toFixed(0)}%`}
          icon={<Zap size={12} />}
        />
      )}
      <GridItem
        label="Items in bundle"
        value={formatNumber(meta.itemsCount)}
        icon={<Package size={12} />}
      />
    </div>
  </div>
);

const LiveTestDetails = ({ meta }: { meta: LiveTestMeta }) => (
  <div className={styles.metaSection}>
    <div className={styles.grid}>
      <GridItem
        label="Start time"
        value={formatDate(meta.startTime)}
        icon={<CalendarDays size={12} />}
      />
      <GridItem
        label="End time"
        value={formatDate(meta.endTime)}
        icon={<CalendarDays size={12} />}
      />
      <GridItem
        label="Max seats"
        value={formatNumber(meta.maxSeats)}
        icon={<Users size={12} />}
      />
      <GridItem
        label="Enrolled"
        value={formatNumber(meta.enrolledCount)}
        icon={<Users size={12} />}
      />
      <GridItem
        label="Entry price"
        value={
          <PriceDisplay
            price={meta.price}
            discountPrice={meta.discountPrice}
            isFree={meta.isFree}
          />
        }
        icon={<Tag size={12} />}
      />
      <GridItem
        label="Prize pool"
        value={formatCurrency(meta.totalPrizePool)}
        icon={<Trophy size={12} />}
      />
      <GridItem
        label="Has prizes"
        value={
          meta.hasPrizes ? (
            <Badge variant="success">Yes</Badge>
          ) : (
            <Badge variant="outline">No</Badge>
          )
        }
        icon={<Trophy size={12} />}
      />
    </div>
  </div>
);

// ─── Shared by the dialog and the split-view pane ─────────────────────────────

export const ContentReviewBadges = ({ review }: { review: ContentReviewAdminView }) => (
  <>
    <Badge variant="outline">
      {contentTypeLabel[review.contentType] ?? review.contentType}
    </Badge>
    <Badge variant={reviewStatusBadgeVariant(review.status)}>
      {reviewStatusLabel(review.status)}
    </Badge>
    {review.publicRequest && <Badge variant="lavender">Public request</Badge>}
    {review.unlistedRequest && <Badge variant="lavender">Unlisted</Badge>}
    {review.contentMeta?.type === "digital_product" && (
      <DownloadBadge allowDownload={review.contentMeta.allowDownload} />
    )}
  </>
);

/* The full preview always opens in a new tab so the review queue stays where it was. */
export const ContentReviewOpenButton = ({
  review,
  size = "sm",
  variant = "primary",
}: {
  review: ContentReviewAdminView;
  size?: "sm" | "md";
  variant?: "primary" | "outline";
}) => {
  const previewPath = reviewPreviewPath(review);
  if (!previewPath) return null;
  return (
    <Button variant={variant} size={size} asChild>
      <a href={previewPath} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={14} />
        Open in new tab
      </a>
    </Button>
  );
};

/* Opens the admin editor in a new tab, for admins who hold the item's section, so the queue stays where it was. */
export const ContentReviewEditButton = ({
  review,
  size = "sm",
}: {
  review: ContentReviewAdminView;
  size?: "sm" | "md";
}) => {
  const { authState } = useAdminAuth();
  const permissions = authState.type === "authenticated" ? authState.admin.permissions ?? [] : [];
  if (!isAdminEditType(review.contentType)) return null;
  if (!hasAdminModule(permissions, [ADMIN_EDIT_MODULES[review.contentType]])) return null;
  const editPath = adminEditPath(review.contentType, review.contentId);
  if (!editPath) return null;
  return (
    <Button variant="outline" size={size} asChild>
      <a href={`${editPath}?from=reviews`} target="_blank" rel="noopener noreferrer">
        <Pencil size={14} />
        Edit
      </a>
    </Button>
  );
};

export const ContentReviewDetailBody = ({ review }: { review: ContentReviewAdminView }) => {
  const type = previewType(review.contentType);

  const renderMeta = () => {
    if (!review.contentMeta) return null;

    const meta = review.contentMeta;

    switch (meta.type) {
      case "mock_test":
        return <MockTestDetails meta={meta} />;
      case "digital_product":
        return <DigitalProductDetails meta={meta} />;
      case "course":
        return <CourseDetails meta={meta} />;
      case "course_bundle":
        return <CourseBundleDetails meta={meta} />;
      case "live_test":
        return <LiveTestDetails meta={meta} />;
      default:
        return null;
    }
  };

  return (
    <>
      <div className={styles.grid}>
        <GridItem
          label="Teacher"
          value={
            <span className={styles.stack}>
              <span>{review.teacherName}</span>
              <span className={styles.subValue}>{review.teacherEmail}</span>
            </span>
          }
          icon={<User size={12} />}
        />
        <GridItem
          label="Submitted on"
          value={formatDate(review.createdAt)}
          icon={<CalendarDays size={12} />}
        />
        {getItemExamNames(review).length > 0 && (
          <GridItem
            label={getItemExamNames(review).length > 1 ? "Exams" : "Exam"}
            value={getItemExamNames(review).join(", ")}
            icon={<FileText size={12} />}
          />
        )}
        {review.reviewedAt && (
          <GridItem
            label={
              review.status === "approved"
                ? "Approved by"
                : review.status === "rejected"
                ? "Rejected by"
                : "Reviewed by"
            }
            value={
              <span className={styles.stack}>
                <span>{review.reviewedByName ?? "Not recorded"}</span>
                <span className={styles.subValue}>{formatDate(review.reviewedAt)}</span>
              </span>
            }
            icon={<UserCheck size={12} />}
          />
        )}
      </div>

      {review.adminNotes && (
        <div
          className={`${styles.adminNotes} ${
            review.status === "rejected" ? styles.adminNotesRejected : ""
          }`}
        >
          <span className={styles.adminNotesLabel}>Admin notes</span>
          <p className={styles.adminNotesText}>{review.adminNotes}</p>
        </div>
      )}

      <Separator />

      {renderMeta()}

      {type ? (
        <AdminPreviewContentLoader type={type} id={review.contentId} />
      ) : (
        <p className={styles.muted}>This content type has no preview.</p>
      )}
    </>
  );
};

// ─── Dialog, used on phones where there is no room for the split view ─────────

interface Props {
  review: ContentReviewAdminView | null;
  onClose: () => void;
  className?: string;
  /* Decision buttons for a pending review, pinned under the details. */
  footer?: React.ReactNode;
}

export const ContentReviewDetailDialog = ({
  review,
  onClose,
  className,
  footer,
}: Props) => {
  const isOpen = review !== null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <ConsoleDialogContent size="xl" className={className} aria-describedby={undefined}>
        <ConsoleDialogHeader title={review?.contentTitle ?? "Content details"}>
          {review && (
            <div className={styles.headerBadgeRow}>
              <ContentReviewBadges review={review} />
              <ContentReviewEditButton review={review} />
              <ContentReviewOpenButton review={review} />
            </div>
          )}
        </ConsoleDialogHeader>

        <ConsoleDialogBody>
          {review && <ContentReviewDetailBody review={review} />}
        </ConsoleDialogBody>
        {footer ? <ConsoleDialogFooter>{footer}</ConsoleDialogFooter> : null}
      </ConsoleDialogContent>
    </Dialog>
  );
};