import React, { useState, useMemo, useRef, useEffect } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { ReviewTeacherReply } from "../components/ReviewTeacherReply";
import { ReportReviewButton } from "../components/ReportReviewButton";
import { hasReviewComment } from "../helpers/reviewComment";
import { Helmet } from "react-helmet";
import { serializeForInlineScript } from "../helpers/serializeForInlineScript";
import { 
  Star, 
  FileText, 
  Globe, 
  User, 
  BookOpen, 
  HardDrive, 
  CheckCircle,
  AlertCircle,
  Eye,
  ChevronRight,
  Files,
  Info,
  Download,
  Tag
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useShopProductDetails, useRelatedProductsQuery, SHOP_PRODUCT_DETAILS_QUERY_KEY } from "../helpers/useShopQuery";
import type { StudyNoteFileSummary, StudyNoteTextSummary } from "../endpoints/shop/details_GET.schema";
import { StudyNotesFileList } from "../components/StudyNotesFileList";
import { NoteTextDialog } from "../components/NoteTextDialog";
import { CART_QUERY_KEY } from "../helpers/useCartQuery";
import { useItemCartActions } from "../helpers/useItemCartActions";
import { postShopEnrollFree } from "../endpoints/shop/enroll-free_POST.schema";
import { useAuth } from "../helpers/useAuth";
import { trackFunnelEvent } from "../helpers/trackFunnelEvent";
import { Placeholder } from "../helpers/placeholderImages";
import { formatLanguages } from "../helpers/itemLanguages";
import { wrapContentTables } from "../helpers/contentTables";
import { sanitizeHtml } from "../helpers/sanitizeHtml";
import { Button } from "../components/Button";
import { PurchaseButtons } from "../components/PurchaseButtons";
import { Badge } from "../components/Badge";
import { Skeleton } from "../components/Skeleton";
import { ExpertResourceCard } from "../components/ExpertResourceCard";
import { studyNoteFacts } from "../helpers/studyNoteFacts";
import { itemPriceProps } from "../helpers/homepageItemUtils";
import { BundleSuggestions } from "../components/BundleSuggestions";
import { TeacherCtaBanner } from "../components/TeacherCtaBanner";
 import { SEOHead } from "../components/SEOHead";
import { Avatar, AvatarImage, AvatarFallback } from "../components/Avatar";
import { ReviewDialog } from "../components/ReviewDialog";
import { VerifiedBadge } from "../components/VerifiedBadge";

const ProductPDFPreview = React.lazy(() => import("../components/ProductPDFPreview").then(m => ({ default: m.ProductPDFPreview })));
import { MobileStickyPurchaseBar } from "../components/MobileStickyPurchaseBar";
import { coursePriceView, formatOfferInr } from "../helpers/courseCouponOffer";
import { DIGITAL_OFFER_RETURN_POLICY, DIGITAL_OFFER_SHIPPING_DETAILS } from "../helpers/digitalOfferShipping";
import { toast } from "sonner";
import { AssetTopRow } from "../components/AssetTopRow";
import { useTrackStorefrontView } from "../helpers/trackStorefrontEvent";
import { PublicCouponsCard } from "../components/PublicCouponsCard";
import { AccessPlanPicker, AccessUntil } from "../components/AccessPlanPicker";
import { useCartPlanInput } from "../helpers/useItemAccessPlans";
import { NotFoundState } from "../components/NotFoundState";
import { isNotFoundError } from "../helpers/isNotFoundError";
import styles from "./study-notes.$noteSlug.module.css";

const ProductDetailsPage: React.FC = () => {
  // 1. useState hooks
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  // The file being previewed. Each file has its own free preview: a row's
  // Preview button opens that file, the sidebar button the only file with one.
  const [previewFile, setPreviewFile] = useState<StudyNoteFileSummary | null>(null);
  // The text note open in the reader dialog.
  const [readingText, setReadingText] = useState<StudyNoteTextSummary | null>(null);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [isStickyBarVisible, setIsStickyBarVisible] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // 2. Navigation and Auth hooks
  const { noteSlug } = useParams<{ noteSlug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { authState } = useAuth();
  const isTeacher = authState.type === 'authenticated' && authState.user.role === 'teacher';
  
  // 3. Query hooks
  const { data, isLoading, isError, error } = useShopProductDetails(noteSlug || null);
  const queryClient = useQueryClient();

  const enrollFreeMutation = useMutation({
    // The server-rendered page always says "not purchased", so a student who already has this note can still claim it.
    // endpoints/shop/enroll-free then answers this 400; refresh the page into its purchased state instead of erroring.
    mutationFn: (input: Parameters<typeof postShopEnrollFree>[0]) =>
      postShopEnrollFree(input).catch((error: unknown) => {
        if (error instanceof Error && error.message === "You have already downloaded this product.") return { message: error.message };
        throw error;
      }),
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      if (noteSlug) {
        queryClient.invalidateQueries({ queryKey: SHOP_PRODUCT_DETAILS_QUERY_KEY(noteSlug) });
      }
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to enroll in free product");
    },
  });

  const product = data?.product;
  const reviews = data?.reviews || [];
  useTrackStorefrontView("digital_product", product?.id);

  // Intersection observer for mobile sticky bar
  useEffect(() => {
    if (!sidebarRef.current) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsStickyBarVisible(!entry.isIntersecting);
      },
      {
        root: null,
        threshold: 0,
        rootMargin: '0px',
      }
    );

    observer.observe(sidebarRef.current);

    return () => {
      observer.disconnect();
    };
  }, [data]);

  // Fetch related products based on category if product data is available
  const { data: relatedData } = useRelatedProductsQuery(product?.id ?? null, 4);

  // 4. useMemo hooks
  
  // Check if current user has purchased this product
  const hasPurchased = data?.product?.isPurchased ?? false;

  // Check if current user has already reviewed
  const hasReviewed = useMemo(() => {
    if (authState.type !== "authenticated" || !reviews.length) return false;
    return reviews.some(r => r.userId === authState.user.id);
  }, [authState, reviews]);

  // Calculate rating breakdown
  const ratingCounts = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach(r => {
      if (r.rating >= 1 && r.rating <= 5) {
        counts[Math.floor(r.rating) as keyof typeof counts]++;
      }
    });
    return counts;
  }, [reviews]);

  // Generate JSON-LD structured data
  const productJsonLd = useMemo(() => {
    if (!product) return null;
    
    const escapeHtml = (text: string) => {
      const map: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
      };
      return text.replace(/[&<>"']/g, (m) => map[m] || m);
    };

    const priceView = coursePriceView(product.price, product.discountPrice, product.couponOffer);
    const productData = {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": escapeHtml(product.title),
      "description": escapeHtml(product.shortDescription || product.description?.replace(/<[^>]*>/g, '').slice(0, 200) || ""),
      "image": product.thumbnailUrl || Placeholder.NOTE,
      "brand": {
        "@type": "Brand",
        "name": escapeHtml(product.teacherName),
      },
      "offers": {
        "@type": "Offer",
        "price": priceView.finalPrice,
        "priceCurrency": "INR",
        "availability": "https://schema.org/InStock",
        "shippingDetails": DIGITAL_OFFER_SHIPPING_DETAILS,
        "hasMerchantReturnPolicy": DIGITAL_OFFER_RETURN_POLICY,
        ...(priceView.offer?.validFrom && {
          "validFrom": new Date(priceView.offer.validFrom).toISOString(),
        }),
        ...(priceView.offer?.validUntil && {
          "priceValidUntil": new Date(priceView.offer.validUntil).toISOString(),
        }),
      },
    };

    if (product.rating !== null && product.reviewsCount > 0) {
      (productData as any).aggregateRating = {
        "@type": "AggregateRating",
        "ratingValue": Number(product.rating).toFixed(1),
        "reviewCount": product.reviewsCount,
      };
    }

    return productData;
  }, [product]);

  const breadcrumbJsonLd = useMemo(() => {
    if (!product) return null;
    
    return {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Study Notes",
          "item": `${window.location.origin}/study-notes`,
        },
        ...(product.category ? [{
          "@type": "ListItem",
          "position": 2,
          "name": product.category,
          "item": `${window.location.origin}/study-notes?category=${encodeURIComponent(product.category)}`,
        }] : []),
        {
          "@type": "ListItem",
          "position": product.category ? 3 : 2,
          "name": product.title,
          "item": window.location.href,
        },
      ],
    };
  }, [product]);

  // 5. Derived values and handlers
  
  // The related endpoint already leaves the current note out of its results
  const relatedProducts = relatedData?.products || [];

  // Determine if user can write a review
  const canReview = authState.type === "authenticated" && hasPurchased && !hasReviewed;
  const hasReviews = reviews.length > 0;
  const writtenReviews = reviews.filter((review) => hasReviewComment(review.reviewText));

  const paidProductId = product && product.price !== 0 ? product.id : null;
  const planInput = useCartPlanInput("digital_product", paidProductId);
  const cartActions = useItemCartActions("digitalProduct", paidProductId, "note_page");

  const handleGetFree = () => {
    if (!product) return;
    trackFunnelEvent("add_to_cart_click", { entity: "digital_product", id: product.id }, { signedIn: authState.type === "authenticated", action: "enroll_free", from: "note_page" });
    if (authState.type !== "authenticated") {
      navigate(`/login?redirectTo=${encodeURIComponent(location.pathname)}`);
      return;
    }
    enrollFreeMutation.mutate({ digitalProductId: product.id });
  };

  // The sidebar offers a preview only when exactly one file has one. With
  // several, each is previewed from its own row in the Files list.
  const previewableFiles = (product?.files ?? []).filter((f) => (f.previewPages ?? 0) > 0);
  const sidebarPreviewFile = previewableFiles.length === 1 ? previewableFiles[0] : null;

  const handlePreviewMain = () => {
    if (!sidebarPreviewFile) return;
    setPreviewFile(sidebarPreviewFile);
    setIsPreviewOpen(true);
  };

  const handlePreviewFile = (file: StudyNoteFileSummary) => {
    setPreviewFile(file);
    setIsPreviewOpen(true);
  };

  const handleScrollToReviews = () => {
    document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleScrollToAuthor = () => {
    document.getElementById('author')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // 6. Early returns for Loading state
  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.layoutGrid}>
          <div className={styles.titleSection}>
            <Skeleton style={{ width: "60%", height: "40px", borderRadius: "var(--radius)" }} />
            <Skeleton style={{ width: "80%", height: "24px", borderRadius: "var(--radius)", marginTop: "var(--spacing-3)" }} />
          </div>
          <div className={styles.mainContent}>
            <Skeleton style={{ width: "100%", height: "400px", borderRadius: "var(--radius-lg)" }} />
          </div>
          <div className={styles.sidebarColumn}>
            <Skeleton style={{ width: "100%", height: "300px", borderRadius: "var(--radius-lg)" }} />
          </div>
        </div>
      </div>
    );
  }

  // 7. Early returns for Error/Not Found state
  if (isError && !isNotFoundError(error)) {
    return (
      <div className={styles.errorContainer}>
        <AlertCircle size={48} className={styles.errorIcon} />
        <h1>Could not load these notes</h1>
        <p>Something went wrong on our side. Please try again in a moment.</p>
        <Button asChild variant="outline" style={{ marginTop: "1rem" }}>
          <Link to="/study-notes">Back to Shop</Link>
        </Button>
      </div>
    );
  }

  if (!product) {
    return <NotFoundState kind="notes" />;
  }

  // 8. Variables that depend on product being defined (after early returns)
  const isFree = product.price === 0;
  const onMainPlan = !planInput.multiple || planInput.accessPlanId === null;
  // Sale price and the teacher's automatic offer, both priced by the server; checkout charges the same.
  const priceView = coursePriceView(product.price, product.discountPrice, onMainPlan ? product.couponOffer : null);
  const formattedPrice = formatOfferInr(priceView.finalPrice);
  const formattedOriginalPrice = priceView.originalPrice !== null ? formatOfferInr(priceView.originalPrice) : null;
  const discountPercentage = priceView.percentOff > 0 ? priceView.percentOff : null;
  const savings = priceView.originalPrice !== null ? Math.round((priceView.originalPrice - priceView.finalPrice) * 100) / 100 : 0;
  const showOffer = priceView.offer !== null && !hasPurchased && !isTeacher;

  // Falls back to a content-derived description instead of an empty
  // <meta name="description"> when the teacher never wrote a short/long
  // description for this product.
  const metaDescription =
    product.shortDescription ||
    (product.description ? product.description.slice(0, 160) : "") ||
    `${product.title} by ${product.teacherName || "a Testkart educator"}${product.examName ? ` for ${product.examName}` : ""} - ${isFree ? "Free" : formattedPrice} study material on Testkart`;
  const hasBadges = !!(product.category || product.examName) || product.allowDownload === true || product.allowDownload === false;

  return (
    <>
      <SEOHead
        title={product.title}
        description={metaDescription}
        image={product.thumbnailUrl || Placeholder.NOTE}
        noIndex={!product.seo.indexable}
      />
      
      {/* JSON-LD Structured Data */}
      {productJsonLd && (
        <Helmet>
          <script type="application/ld+json">
            {serializeForInlineScript(productJsonLd)}
          </script>
        </Helmet>
      )}
      {breadcrumbJsonLd && (
        <Helmet>
          <script type="application/ld+json">
            {serializeForInlineScript(breadcrumbJsonLd)}
          </script>
        </Helmet>
      )}

      <div className={styles.container}>
        <nav className={styles.breadcrumb}>
          <Link to="/study-notes">Study Notes</Link>
          <ChevronRight size={14} />
          <span>{product.title}</span>
        </nav>

        <div className={styles.layoutGrid}>
          <div className={styles.titleSection}>
            <AssetTopRow
              leading={hasBadges ? "breadcrumb" : "title"}
              kind="study-note"
              handle={product.slug}
              title={product.title}
              className={styles.topRow}
            >
              <div className={styles.titleBlock}>
                {hasBadges && (
                  <div className={styles.badgesRow}>
                    {product.category && (
                      <Badge variant="secondary" className={styles.categoryBadge}>{product.category}</Badge>
                    )}
                    {product.examName && (
                      product.examSlug ? (
                        <Link to={`/exams/${product.examSlug}`} className={styles.examBadgeLink}>
                          <Badge variant="default" className={styles.categoryBadge}>{product.examName}</Badge>
                        </Link>
                      ) : (
                        <Badge variant="default" className={styles.categoryBadge}>{product.examName}</Badge>
                      )
                    )}
                    {product.allowDownload === true && (
                      <Badge variant="success" className={`${styles.categoryBadge} ${styles.downloadBadge}`}>
                        <Download size={12} aria-hidden="true" />
                        Downloadable
                      </Badge>
                    )}
                    {product.allowDownload === false && (
                      <Badge variant="lavender" className={`${styles.categoryBadge} ${styles.downloadBadge}`}>
                        <Eye size={12} aria-hidden="true" />
                        Read online only
                      </Badge>
                    )}
                  </div>
                )}
                <h1 className={styles.title}>{product.title}</h1>
              </div>
            </AssetTopRow>
            {product.shortDescription && (
              <p className={styles.shortDesc}>{product.shortDescription}</p>
            )}

            <div className={styles.heroMeta}>
              {product.rating != null && (
                <div className={styles.heroRating}>
                  <span className={styles.heroRatingNumber}>{Number(product.rating).toFixed(1)}</span>
                  <div className={styles.heroStars}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        size={16}
                        fill={i < Math.round(Number(product.rating)) ? "currentColor" : "none"}
                        className={i < Math.round(Number(product.rating)) ? styles.starIcon : styles.starEmpty}
                      />
                    ))}
                  </div>
                  <button type="button" onClick={handleScrollToReviews} className={styles.heroScrollLink}>
                    ({product.reviewsCount.toLocaleString()} reviews)
                  </button>
                </div>
              )}
              <div className={styles.heroMetaItem}>
                <FileText size={16} />
                <span>{product.pageCount ? `${product.pageCount} pages` : 'Page count unavailable'}</span>
              </div>
              {product.fileCount > 1 && (
                <div className={styles.heroMetaItem}>
                  <Files size={16} />
                  <span>{product.fileCount} files</span>
                </div>
              )}
              <div className={styles.heroMetaItem}>
                <span>By</span>
                <span className={styles.heroTeacher}>
                  <button type="button" onClick={handleScrollToAuthor} className={styles.heroScrollLink}>
                    {product.teacherName}
                  </button>
                  <VerifiedBadge isVerified={product.teacherVerified} size="sm" />
                </span>
              </div>
            </div>
          </div>

          <div className={styles.mainContent}>
            <div className={styles.contentSections}>
              {!hasPurchased && !isFree && (
                <PublicCouponsCard
                  itemType="digital_product"
                  itemId={product.id}
                  className={styles.couponsSlot}
                  spaced={false}
                  autoAppliedPromoCodeId={product.couponOffer?.promoCodeId ?? null}
                />
              )}
              {product.files && product.files.length > 0 && (
                <StudyNotesFileList
                  className={styles.filesSlot}
                  productId={product.id}
                  files={product.files}
                  sections={product.sections}
                  texts={product.texts}
                  isPurchased={hasPurchased}
                  onPreview={handlePreviewFile}
                  onReadText={setReadingText}
                />
              )}

              <div className={styles.section}>
                <h2>Description</h2>
                <div className={`${styles.description} tk-soft-tables`} dangerouslySetInnerHTML={{ __html: wrapContentTables(sanitizeHtml(product.description)) }} />
              </div>

          {product.tags && product.tags.length > 0 && (
            <div className={styles.section}>
              <h2>Tags</h2>
              <div className={styles.tags}>
                {product.tags.map(tag => (
                  <Badge key={tag} variant="secondary">{tag}</Badge>
                ))}
              </div>
            </div>
          )}

          {!hasReviews && canReview && (
            <div className={styles.reviewPrompt}>
              <div className={styles.reviewPromptText}>
                <span className={styles.reviewPromptTitle}>Rate these notes</span>
                <span className={styles.reviewPromptHint}>No reviews yet. Yours will help other students decide.</span>
              </div>
              <Button
                size="sm"
                onClick={() => setIsReviewDialogOpen(true)}
                className={styles.writeReviewButton}
              >
                Write a Review
              </Button>
            </div>
          )}

          {hasReviews && (
          <div id="reviews" className={styles.section}>
            <h2>Student Reviews</h2>

            <div className={styles.reviewsContainer}>
               <div className={styles.ratingSummary}>
                  <div className={styles.averageRating}>
                     <span className={styles.bigRating}>{Number(product.rating ?? 0).toFixed(1)}</span>
                     <div className={styles.averageStars}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star 
                            key={i} 
                            size={20} 
                            fill={product.rating && i < Math.round(Number(product.rating)) ? "currentColor" : "none"} 
                            className={product.rating && i < Math.round(Number(product.rating)) ? styles.starIcon : styles.starEmpty} 
                          />
                        ))}
                     </div>
                     <span className={styles.totalReviews}>
                       {product.reviewsCount} {product.reviewsCount === 1 ? "review" : "reviews"}
                     </span>
                     {canReview && (
                        <Button
                          size="sm"
                          onClick={() => setIsReviewDialogOpen(true)}
                          className={styles.writeReviewButton}
                        >
                          Write a Review
                        </Button>
                      )}
                  </div>
                  <div className={styles.ratingBars}>
                     {[5, 4, 3, 2, 1].map(stars => {
                        const count = ratingCounts[stars as keyof typeof ratingCounts];
                        const percentage = reviews.length ? (count / reviews.length) * 100 : 0;
                        return (
                          <div key={stars} className={styles.ratingBarRow}>
                             <span className={styles.starLabel}>{stars} <Star size={12} fill="currentColor" className={styles.starIcon} /></span>
                             <div className={styles.barContainer}>
                                <div className={styles.barFill} style={{ width: `${percentage}%` }}></div>
                             </div>
                             <span className={styles.barCount}>{count}</span>
                          </div>
                        );
                     })}
                  </div>
               </div>

              {writtenReviews.length > 0 && (
              <div className={styles.reviewsList}>
                  {writtenReviews.map(review => (
                    <div key={review.id} className={styles.reviewCard}>
                      <div className={styles.reviewHeader}>
                        <Avatar className={styles.reviewerAvatar}>
                          <AvatarFallback>{review.reviewerName.charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className={styles.reviewerInfo}>
                          <span className={styles.reviewerName}>{review.reviewerName}</span>
                          <span className={styles.reviewDate}>
                            {review.createdAt && new Date(review.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className={styles.reviewRating}>
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star 
                              key={i} 
                              size={14} 
                              fill={i < review.rating ? "currentColor" : "none"} 
                              className={i < review.rating ? styles.starIcon : styles.starEmpty} 
                            />
                          ))}
                        </div>
                      </div>
                      <p className={styles.reviewText}>{review.reviewText}</p>
                      <ReviewTeacherReply reply={review.teacherReply} repliedAt={review.teacherRepliedAt} />
                      {!(authState.type === "authenticated" && review.userId === authState.user.id) && (
                        <ReportReviewButton
                          reviewId={review.id}
                          reviewerName={review.reviewerName}
                          reviewText={review.reviewText ?? ""}
                          pagePath={`/study-notes/${product.slug}`}
                        />
                      )}
                    </div>
                  ))}
              </div>
              )}
            </div>
          </div>
          )}

          {/* Author Section */}
          <div id="author" className={styles.section}>
            <h2>About the Author</h2>
            <div className={styles.authorCard}>
              <Avatar className={styles.authorAvatar}>
                {product.teacherAvatar && (
                  <AvatarImage
                    src={product.teacherAvatar || undefined}
                  />
                )}
                <AvatarFallback>
                  <User size={24} />
                </AvatarFallback>
              </Avatar>
              <div className={styles.authorInfo}>
                <div className={styles.authorNameRow}>
                  <Link
                    to={`/expert/${product.teacherSlug}`}
                    className={styles.authorName}
                  >
                    {product.teacherName}
                  </Link>
                  <VerifiedBadge isVerified={product.teacherVerified} size="sm" />
                </div>
                {product.teacherBio && (
                  <p className={styles.authorBio}>{product.teacherBio}</p>
                )}
              </div>
              <Button asChild variant="outline" size="sm" className={styles.authorProfileButton}>
                <Link to={`/expert/${product.teacherSlug}`}>
                  View Profile
                </Link>
              </Button>
            </div>
          </div>

          {/* Related Study Notes - internal cross-links to sibling notes, the
              page's only related-content block. Same card as the /study-notes hub. */}
          {relatedProducts.length > 0 && (
            <div className={styles.section}>
              <h2>Related Study Notes</h2>
              <div className={styles.relatedGrid}>
                {relatedProducts.map((relatedProduct) => (
                  <ExpertResourceCard
                    key={relatedProduct.id}
                    to={"/study-notes/" + relatedProduct.slug}
                    kind="notes"
                    title={relatedProduct.title.trim()}
                    thumbnailUrl={relatedProduct.thumbnailUrl}
                    rating={relatedProduct.rating}
                    ratingsCount={relatedProduct.ratingsCount}
                    facts={studyNoteFacts(relatedProduct)}
                    educator={{
                      name: relatedProduct.teacherName,
          slug: relatedProduct.teacherSlug,
                      avatarUrl: relatedProduct.teacherAvatar,
                      isVerified: relatedProduct.teacherIsVerified,
                    }}
                    price={itemPriceProps(relatedProduct.price, relatedProduct.discountPrice)}
                  />
                ))}
              </div>
            </div>
          )}

              {product.disclaimer && (
                <div className={styles.disclaimerSection} style={{ whiteSpace: 'pre-wrap' }}>
                  {product.disclaimer}
                </div>
              )}
            </div>
          </div>

          <div ref={sidebarRef} className={styles.sidebarColumn}>
            <div className={styles.sidebarCard}>
              {product.thumbnailUrl && (
                <div className={styles.cover}>
                  <div className={styles.coverFrame}>
                    <img
                      src={product.thumbnailUrl}
                      alt=""
                      decoding="async"
                      onError={(e) => {
                        const cover = e.currentTarget.closest(`.${styles.cover}`);
                        if (cover instanceof HTMLElement) cover.hidden = true;
                      }}
                    />
                  </div>
                </div>
              )}
              <div className={styles.pricingContent}>
                <Link to={`/expert/${product.teacherSlug}`} className={styles.writer}>
                  <Avatar className={styles.writerAvatar}>
                    <AvatarImage src={product.teacherAvatar || undefined} alt="" />
                    <AvatarFallback><User size={18} /></AvatarFallback>
                  </Avatar>
                  <span className={styles.writerInfo}>
                    <span className={styles.writerLabel}>Written by</span>
                    <span className={styles.writerNameRow}>
                      <span className={styles.writerName}>{product.teacherName}</span>
                      <VerifiedBadge isVerified={product.teacherVerified} size="sm" />
                    </span>
                  </span>
                  <ChevronRight size={18} className={styles.writerChevron} aria-hidden="true" />
                </Link>

                <div className={styles.priceRow}>
                  <span className={styles.priceGroup}>
                    {!planInput.multiple && (
                      <span className={`${styles.price} ${isFree ? styles.freePrice : ''}`}>
                        {isFree ? 'Free' : formattedPrice}
                      </span>
                    )}
                    {!planInput.multiple && formattedOriginalPrice && (
                      <>
                        <s className={styles.originalPrice}>{formattedOriginalPrice}</s>
                        {discountPercentage !== null && (
                          <span className={styles.discount}>{discountPercentage}% OFF</span>
                        )}
                      </>
                    )}
                  </span>
                  {hasReviews ? (
                    <button type="button" className={styles.ratingChip} onClick={handleScrollToReviews}>
                      <Star size={14} fill="currentColor" className={styles.starIcon} aria-hidden="true" />
                      <span className={styles.ratingValue}>
                        {product.rating ? Number(product.rating).toFixed(1) : "New"}
                      </span>
                      <span className={styles.reviewCount}>
                        ({product.reviewsCount} {product.reviewsCount === 1 ? "review" : "reviews"})
                      </span>
                    </button>
                  ) : (
                    <span className={`${styles.ratingChip} ${styles.ratingChipStatic}`}>
                      <Star size={14} fill="currentColor" className={styles.starIcon} aria-hidden="true" />
                      <span className={styles.ratingValue}>New</span>
                    </span>
                  )}
                </div>

                {showOffer && priceView.offer && (
                  <div className={styles.offerNote}>
                    <Tag size={15} aria-hidden="true" className={styles.offerNoteIcon} />
                    <div>
                      <p className={styles.offerSaving}>You save {formatOfferInr(savings)}</p>
                      <p className={styles.offerText}>
                        Teacher offer <strong>{priceView.offer.code}</strong> applied automatically. No code needed.
                      </p>
                    </div>
                  </div>
                )}

                {!isFree && !hasPurchased && !isTeacher && <AccessPlanPicker kind="digital_product" id={product.id} />}

                {isTeacher ? (
                  <div className={styles.studentsNotice} role="note">
                    <span className={styles.studentsNoticeIcon} aria-hidden="true">
                      <Info size={16} />
                    </span>
                    <div>
                      <p className={styles.studentsNoticeTitle}>For Students Only</p>
                      <p className={styles.studentsNoticeText}>
                        Study notes are designed for students. Teachers cannot purchase study notes.
                      </p>
                    </div>
                  </div>
                ) : hasPurchased ? (
                  <div className={styles.ownedBanner}>
                    <span className={styles.ownedBannerIcon} aria-hidden="true">
                      <CheckCircle size={16} />
                    </span>
                    <span>You own these study notes</span>
                  </div>
                ) : null}

                {hasPurchased && !isTeacher && <AccessUntil kind="digital_product" id={product.id} />}

                {!isTeacher && (
                  hasPurchased ? (
                    <Button asChild size="lg" className={`${styles.primaryCta} ${styles.ownedCta}`}>
                      <Link to="/student/shop">
                        <CheckCircle size={18} /> Go to Dashboard
                      </Link>
                    </Button>
                  ) : isFree ? (
                    <Button
                      size="lg"
                      className={styles.primaryCta}
                      onClick={handleGetFree}
                      disabled={enrollFreeMutation.isPending}
                    >
                      {enrollFreeMutation.isPending ? (
                        "Processing..."
                      ) : (
                        <>
                          <BookOpen size={18} /> Get for Free
                        </>
                      )}
                    </Button>
                  ) : (
                    <PurchaseButtons
                      cartLabel={cartActions.label}
                      isAdding={cartActions.isAdding}
                      onAdd={cartActions.add}
                      isBuying={cartActions.isBuying}
                      onBuy={cartActions.buy}
                    />
                  )
                )}

                {sidebarPreviewFile && (
                  <Button
                    size="lg"
                    variant="outline"
                    className={styles.previewCta}
                    onClick={handlePreviewMain}
                  >
                    <Eye size={18} /> Preview {sidebarPreviewFile.previewPages}{" "}
                    {sidebarPreviewFile.previewPages === 1 ? "page" : "pages"}
                  </Button>
                )}

                <div className={styles.includes}>
                  <span className={styles.includesLabel}>This includes</span>
                  <ul className={styles.includesList}>
                    {product.fileCount != null && product.fileCount > 1 && (
                      <li>
                        <span className={`${styles.includesIcon} ${styles.toneLavender}`} aria-hidden="true">
                          <Files size={15} />
                        </span>
                        <span>{product.fileCount} files</span>
                      </li>
                    )}
                    <li>
                      <span className={`${styles.includesIcon} ${styles.tonePeach}`} aria-hidden="true">
                        <FileText size={15} />
                      </span>
                      <span>{product.pageCount ? `${product.pageCount} pages` : "Page count unavailable"}</span>
                    </li>
                    {product.fileSizeBytes && (
                      <li>
                        <span className={`${styles.includesIcon} ${styles.toneBlue}`} aria-hidden="true">
                          <HardDrive size={15} />
                        </span>
                        <span>{(product.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB PDF</span>
                      </li>
                    )}
                    {formatLanguages(product) && (
                      <li>
                        <span className={`${styles.includesIcon} ${styles.toneSage}`} aria-hidden="true">
                          <Globe size={15} />
                        </span>
                        <span>{formatLanguages(product)}</span>
                      </li>
                    )}
                    {product.allowDownload === true && (
                      <li>
                        <span className={`${styles.includesIcon} ${styles.toneSage}`} aria-hidden="true">
                          <Download size={15} />
                        </span>
                        <span>Downloadable PDF</span>
                      </li>
                    )}
                    {product.allowDownload === false && (
                      <li>
                        <span className={`${styles.includesIcon} ${styles.toneLavender}`} aria-hidden="true">
                          <Eye size={15} />
                        </span>
                        <span>Read online only</span>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        <BundleSuggestions
          teacherId={product.teacherId}
          title="Save with Bundles"
          className={styles.bundleSuggestions}
        />

        <TeacherCtaBanner className={styles.teacherCta} />

        {product && (
          <>
            <React.Suspense fallback={null}>
              <ProductPDFPreview 
                product={product} 
                isOpen={isPreviewOpen} 
                onClose={() => setIsPreviewOpen(false)}
                file={previewFile}
              />
            </React.Suspense>

            <NoteTextDialog
              productId={product.id}
              text={readingText}
              note={readingText && !hasPurchased ? "Free preview" : undefined}
              onClose={() => setReadingText(null)}
            />
            
            {canReview && (
              <ReviewDialog
                isOpen={isReviewDialogOpen}
                onClose={() => setIsReviewDialogOpen(false)}
                digitalProductId={product.id}
                productSlug={product.slug}
                testPackageTitle={product.title}
              />
            )}
          </>
        )}

        {product && (
          <MobileStickyPurchaseBar
            product={{
              type: 'digitalProduct',
              id: product.id,
              price: product.price,
              discountPrice: product.discountPrice ?? null,
              couponOffer: product.couponOffer,
              isEnrolled: hasPurchased,
            }}
            isVisible={isStickyBarVisible}
          />
        )}
      </div>
    </>
  );
};

export default ProductDetailsPage;