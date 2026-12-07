import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet";
import { Button } from '../components/Button';
import { useTeacherTestsQuery, useTeacherTestItemsQuery } from '../helpers/useTeacherTestsQuery';
import { useTeacherTestMutations } from '../helpers/useTeacherTestMutations';
import { usePublishesWithoutReview } from '../helpers/usePublishesWithoutReview';
import { useInvalidateCreatorBonus } from '../helpers/useCreatorBonus';
import { useTeacherLiveTestsQuery } from '../helpers/useTeacherLiveTestsQuery';
import { usePublishCap } from '../helpers/usePublishCap';
import { Skeleton } from '../components/Skeleton';
import { Badge } from '../components/Badge';
import { WithdrawReviewButton } from '../components/WithdrawReviewButton';
import { TeacherRejectionBanner } from '../components/TeacherRejectionBanner';
import { ContentVisibilityPanel } from '../components/ContentVisibilityPanel';
import { CreatorBonusClaimCard } from '../components/CreatorBonusClaimCard';
import type { TestItemWithQuestionsCount } from "../endpoints/teacher/test-items/list_GET.schema";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Edit,
  ExternalLink,
  ImageOff,
  XCircle,
} from "lucide-react";
import { sanitizeHtml } from "../helpers/sanitizeHtml";
import { MIN_SERIES_QUESTIONS } from "../helpers/testSeriesMinimum";
import { isScheduledAhead, isTestAvailableNow } from "../helpers/testSchedule";
import { TestSeriesSteps } from "../components/TestSeriesSteps";
import styles from "./teacher.create-test.$testId.review.module.css";

const parseJsonArray = (val: unknown): string[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val as string[];
  if (typeof val === 'string') { try { return JSON.parse(val) || []; } catch { return []; } }
  return [];
};

const formatInr = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

const formatDateTime = (value: Date | string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
    : "Not set";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const effectiveDuration = (item: TestItemWithQuestionsCount) =>
  item.subjectWiseTiming
    ? item.totalSubjectDurationMinutes ?? 0
    : item.questionWiseTiming
    ? item.totalQuestionDurationMinutes ?? 0
    : item.durationMinutes;

// Subjects with different question counts are normal and not flagged; only a
// genuinely empty subject is. A test scheduled for later may still be empty.
const itemIssues = (item: TestItemWithQuestionsCount): string[] => {
  if (item.questionsCount === 0) return isScheduledAhead(item.scheduledDate) ? [] : ["No questions yet"];
  const issues: string[] = [];
  if (item.missingAnswerCount > 0) {
    issues.push(`${plural(item.missingAnswerCount, "question")} without a correct answer`);
  }
  if (item.subjectsCount > 1 && item.minSubjectQuestionCount === 0 && !isScheduledAhead(item.scheduledDate)) {
    issues.push("A subject has no questions");
  }
  return issues;
};

type CheckState = "pass" | "fail" | "advisory";

type Check = {
  id: string;
  label: string;
  state: CheckState;
  note?: string;
  action?: { label: string; to: string };
  items?: { id: number; title: string; detail?: string; fixLabel: string; to: string }[];
};

const CHECK_ICON: Record<CheckState, React.ReactNode> = {
  pass: <CheckCircle2 size={18} aria-hidden="true" />,
  fail: <XCircle size={18} aria-hidden="true" />,
  advisory: <AlertCircle size={18} aria-hidden="true" />,
};

const CHECK_STATUS: Record<CheckState, string> = {
  pass: "Passed",
  fail: "Needs fixing",
  advisory: "Recommended",
};

const CHECK_CLASS: Record<CheckState, string> = {
  pass: styles.checkPass,
  fail: styles.checkFail,
  advisory: styles.checkAdvisory,
};

const Page = () => {
  const { testId } = useParams();
  const navigate = useNavigate();
  const packageId = Number(testId);

  // The last stop in the flow, often reached seconds after the series or its
  // items changed, so it refetches on arrival instead of trusting the cache,
  // and offers a manual retry so a slow load is not a dead end.
  const { data: tests, isFetching: isTestsFetching, isError: isTestsError, refetch: refetchTests } =
    useTeacherTestsQuery({ refetchOnMount: "always" });
  const { data: testItems, isFetching: isItemsFetching, isError: isItemsError, refetch: refetchItems } =
    useTeacherTestItemsQuery(packageId, { refetchOnMount: "always" });
  const { data: liveTestsData, isFetching: isLiveTestsFetching } = useTeacherLiveTestsQuery({ mockTestId: packageId });
  const { usePublishTestMutation, usePublishLiveTestMutation } = useTeacherTestMutations();
  const publishMutation = usePublishTestMutation();
  const publishLiveMutation = usePublishLiveTestMutation();
  const [claimBonus, setClaimBonus] = useState(false);
  const [testsOpen, setTestsOpen] = useState(false);
  const [examCampaignId, setExamCampaignId] = useState<number | null>(null);
  const publishesDirectly = usePublishesWithoutReview();
  const publishCap = usePublishCap("testSeries");
  const invalidateCreatorBonus = useInvalidateCreatorBonus();
  const pickExamBonus = useCallback((campaignId: number | null) => {
    setExamCampaignId(campaignId);
    if (campaignId !== null) setClaimBonus(false);
  }, []);

  const testPackage = tests?.find((t) => t.id === packageId);
  const liveTest = liveTestsData?.tests.find((lt) => lt.mockTestId === packageId);
  const isLiveTest = !!liveTest;

  // Skeleton until the arrival refetches settle once. After that a background
  // refetch (an invalidation from a mutation) updates the page in place.
  const isAnyFetching = isTestsFetching || isItemsFetching || isLiveTestsFetching;
  const [hasArrived, setHasArrived] = useState(false);
  useEffect(() => {
    if (!isAnyFetching) setHasArrived(true);
  }, [isAnyFetching]);
  const isInitialLoading = !hasArrived && isAnyFetching;

  // Both publish hooks toast their own success and error. The page stays put:
  // the refetch that follows shows "Live on Testkart" or "In review" here, with
  // the next action, instead of dropping the teacher on the list.
  const handlePublish = () => {
    if (isLiveTest && liveTest) {
      publishLiveMutation.mutate({ testId: packageId });
    } else {
      const listed = testPackage?.visibility !== "unlisted";
      publishMutation.mutate(
        {
          testId: packageId,
          claimCreatorBonus: (claimBonus && listed) || undefined,
          examBonusCampaignId: (listed && examCampaignId) || undefined,
        },
        {
          // The last slot may have gone: refresh what the card offers.
          onError: () => invalidateCreatorBonus(),
        }
      );
    }
  };

  const testItemsLink = `/teacher/create-test/${packageId}/test-items`;
  const basicInfoLink = `/teacher/create-test/basic-info?testId=${packageId}`;

  if (isInitialLoading) {
    return (
      <div className={styles.page}>
        <Skeleton style={{ height: "4.5rem", maxWidth: "40rem" }} />
        <div className={styles.layout}>
          <div className={styles.rail}>
            <Skeleton style={{ height: "22rem" }} />
          </div>
          <div className={styles.content}>
            <Skeleton style={{ height: "34rem" }} />
          </div>
        </div>
      </div>
    );
  }

  if (!testPackage || !testItems) {
    return (
      <div className={styles.page}>
        <div className={styles.loadError} role="alert">
          <span className={styles.loadErrorIcon}>
            <AlertTriangle size={24} aria-hidden="true" />
          </span>
          <h2>Could not load the review</h2>
          <p>
            {isTestsError || isItemsError
              ? "The test series details did not load. Check your connection and try again."
              : "This can happen right after creating a test series. Give it a moment and try again."}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              refetchTests();
              refetchItems();
            }}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }

  const orderedItems = [...testItems].sort((a, b) => a.orderIndex - b.orderIndex || a.id - b.id);
  const questionsLink = (itemId: number) => `/teacher/create-test/${packageId}/test-items/${itemId}/questions`;

  // Failing checks block publishing. The thumbnail check is advisory and holds
  // nothing up. Every failure links to the page that fixes it.
  const checks: Check[] = [];
  if (orderedItems.length === 0) {
    checks.push({
      id: "tests",
      label: "Has at least one test",
      state: "fail",
      note: "Add a test and its questions before publishing.",
      action: { label: "Add a test", to: testItemsLink },
    });
  } else {
    if (!isLiveTest) {
      const availableNow = orderedItems.some((item) =>
        isTestAvailableNow({ totalQuestions: item.questionsCount, scheduledDate: item.scheduledDate })
      );
      checks.push({
        id: "availableNow",
        label: "At least one test is open now",
        state: availableNow ? "pass" : "fail",
        note: availableNow
          ? undefined
          : "Add questions to a test that is not scheduled for later. Scheduled tests can stay empty until they open.",
        action: availableNow ? undefined : { label: "Open tests", to: testItemsLink },
      });
    }
    // Tests scheduled for later may be published empty; they fill in before they open.
    const emptyItems = orderedItems.filter(
      (item) => item.questionsCount === 0 && (isLiveTest || !isScheduledAhead(item.scheduledDate))
    );
    const unansweredItems = orderedItems.filter((item) => item.questionsCount > 0 && item.missingAnswerCount > 0);
    checks.push({
      id: "questions",
      label: isLiveTest ? "Every test has questions" : "Every open test has questions",
      state: emptyItems.length > 0 ? "fail" : "pass",
      items: emptyItems.map((item) => ({
        id: item.id,
        title: item.title,
        fixLabel: "Add questions",
        to: questionsLink(item.id),
      })),
    });
    if (!isLiveTest) {
      const seriesQuestions = orderedItems.reduce((sum, item) => sum + item.questionsCount, 0);
      const enough = seriesQuestions >= MIN_SERIES_QUESTIONS;
      checks.push({
        id: "minQuestions",
        label: `At least ${MIN_SERIES_QUESTIONS} questions in the series`,
        state: enough ? "pass" : "fail",
        note: enough ? undefined : `It has ${plural(seriesQuestions, "question")} so far.`,
        action: enough ? undefined : { label: "Add questions", to: testItemsLink },
      });
    }
    checks.push({
      id: "answers",
      label: "Every question has a correct answer",
      state: unansweredItems.length > 0 ? "fail" : "pass",
      items: unansweredItems.map((item) => ({
        id: item.id,
        title: item.title,
        detail: plural(item.missingAnswerCount, "question"),
        fixLabel: "Mark answers",
        to: questionsLink(item.id),
      })),
    });
    if (orderedItems.some((item) => item.subjectsCount > 1)) {
      const emptySubjectItems = orderedItems.filter(
        (item) =>
          item.questionsCount > 0 &&
          item.subjectsCount > 1 &&
          item.minSubjectQuestionCount === 0 &&
          (isLiveTest || !isScheduledAhead(item.scheduledDate)),
      );
      checks.push({
        id: "subjects",
        label: "Every subject has questions",
        state: emptySubjectItems.length > 0 ? "fail" : "pass",
        items: emptySubjectItems.map((item) => ({
          id: item.id,
          title: item.title,
          fixLabel: "Add questions",
          to: questionsLink(item.id),
        })),
      });
    }
  }
  checks.push(
    testPackage.thumbnailUrl
      ? { id: "thumbnail", label: "Listing has a thumbnail", state: "pass" }
      : {
          id: "thumbnail",
          label: "Listing has a thumbnail",
          state: "advisory",
          note: "Optional, but a thumbnail helps the series stand out in the marketplace.",
          action: { label: "Add thumbnail", to: `${basicInfoLink}&focus=thumbnailUrl` },
        },
  );

  const failCount = checks.filter((check) => check.state === "fail").length;
  const passCount = checks.filter((check) => check.state === "pass").length;
  const isReadyToPublish = orderedItems.length > 0 && failCount === 0;

  // A published series cannot be published again (the server refuses it), and a
  // live test is published once isActive is set, so both get a live panel
  // instead of a publish button that does nothing useful. The same goes for one
  // already waiting on admin review.
  const isAlreadyLive = isLiveTest && liveTest ? !!liveTest.isActive : !!testPackage.isPublished;
  const isInReview = isLiveTest && liveTest ? liveTest.inReview : testPackage.inReview;
  const isUnlisted = (isLiveTest && liveTest ? liveTest.visibility : testPackage.visibility) === "unlisted";
  const kindLabel = isLiveTest ? "live test" : "test series";
  const isPublishing = publishMutation.isPending || publishLiveMutation.isPending;
  // Admins and unlisted items publish directly; a bonus claim always goes through review, even for an admin.
  const claimsBonus = (claimBonus || examCampaignId !== null) && !isLiveTest;
  const goesLiveNow = (publishesDirectly || isUnlisted) && !claimsBonus;

  // At the publish cap (live tests count as test series) the teacher sees it
  // before pressing submit, with the way to upgrade.
  const capReached = publishCap.reached;
  const canUpgrade = publishCap.canUpgrade;
  const capMessage = publishCap.message;

  const verdict = isAlreadyLive
    ? "live"
    : isInReview
      ? "inReview"
      : !isReadyToPublish
        ? "blocked"
        : capReached
          ? "capped"
          : "ready";

  const totalQuestions = orderedItems.reduce((sum, item) => sum + item.questionsCount, 0);
  const durations = orderedItems.map(effectiveDuration);
  const totalMinutes = durations.every((minutes) => minutes > 0)
    ? durations.reduce((sum, minutes) => sum + minutes, 0)
    : null;

  const price = Number(testPackage.price);
  const discount = testPackage.discountPrice === null ? null : Number(testPackage.discountPrice);
  const salePrice = discount !== null && discount > 0 && discount < price ? discount : null;
  const whatYouLearn = parseJsonArray(testPackage.whatYouLearn);
  const requirements = parseJsonArray(testPackage.requirements);
  const longDescription = testPackage.longDescription?.trim() ? testPackage.longDescription : null;

  const doneLink = isLiveTest ? "/teacher/live-tests" : "/teacher/test-series";
  // A live test's public slug is its package's slug.
  const listingLink = isLiveTest && liveTest ? `/live-test/${testPackage.slug}` : `/mock-test/${testPackage.slug}`;

  return (
    <>
      <Helmet>
        <title>Review and submit | Testkart</title>
        <meta name="description" content="Review your mock test package and submit it for publishing." />
      </Helmet>
      <div className={isLiveTest ? styles.page : `${styles.page} tk-flow`}>
        {isLiveTest ? (
          <header className={styles.header}>
            <div className={styles.headerTitle}>
              <h1>{isAlreadyLive || isInReview ? "Review" : "Review and submit"}</h1>
              <Badge variant="secondary">Live test</Badge>
            </div>
            <p>
              {isAlreadyLive
                ? "Check what students see and fix anything flagged."
                : isInReview
                ? `Your ${kindLabel} is with our team for review.`
                : `Check your ${kindLabel} the way students will see it, then ${goesLiveNow ? "publish it" : "submit it for review"}.`}
            </p>
          </header>
        ) : (
          <TestSeriesSteps current="publish" packageId={packageId} back={basicInfoLink} />
        )}

        <TeacherRejectionBanner
          contentType={isLiveTest && liveTest ? "live_test" : "mock_test"}
          contentId={isLiveTest && liveTest ? liveTest.id : packageId}
        />

        <div className={styles.layout}>
          <aside className={styles.rail} aria-labelledby="review-verdict">
            <div className={styles.railCard}>
              <div
                className={`${styles.verdict} ${verdict === "blocked" || verdict === "capped" ? styles.verdictBlocked : styles.verdictBrand}`}
                aria-live="polite"
              >
                {verdict === "live" && (
                  <>
                    <h2 id="review-verdict" className={styles.verdictTitle}>Live on Testkart</h2>
                    <p className={styles.verdictBody}>
                      {isUnlisted
                        ? `Anyone with the link can open this ${kindLabel} now; it stays out of search and listings.`
                        : `Students can find this ${kindLabel} now.`}{" "}
                      Changes you save go live right away.
                      {failCount > 0 && " Fix the checks marked below."}
                    </p>
                    <div className={styles.verdictActions}>
                      <Button asChild size="lg">
                        <Link to={doneLink}>Done</Link>
                      </Button>
                      <Button asChild size="lg" variant="outline">
                        <Link to={listingLink} target="_blank" rel="noopener noreferrer">
                          View listing <ExternalLink aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </>
                )}
                {verdict === "inReview" && (
                  <>
                    <h2 id="review-verdict" className={styles.verdictTitle}>In review</h2>
                    <p className={styles.verdictBody}>
                      Our team is reviewing this {kindLabel}.{" "}
                      {isUnlisted
                        ? "Once it is approved it opens for anyone with the link"
                        : "Students can find it once it is approved"}
                      , and we will email you when it is approved or needs changes. You can keep editing it meanwhile.
                    </p>
                    <div className={styles.verdictActions}>
                      <Button asChild size="lg">
                        <Link to={doneLink}>Done</Link>
                      </Button>
                      <WithdrawReviewButton
                        size="lg"
                        contentType={isLiveTest && liveTest ? "live_test" : "mock_test"}
                        contentId={isLiveTest && liveTest ? liveTest.id : packageId}
                        title={testPackage.title}
                      />
                    </div>
                  </>
                )}
                {verdict === "ready" && (
                  <>
                    <h2 id="review-verdict" className={styles.verdictTitle}>
                      {goesLiveNow ? "Ready to publish" : "Ready to submit"}
                    </h2>
                    <p className={styles.verdictBody}>
                      {plural(orderedItems.length, "test")} and {plural(totalQuestions, "question")} pass every
                      required check.{" "}
                      {goesLiveNow
                        ? isUnlisted
                          ? "It goes live as unlisted as soon as you publish, for anyone with the link."
                          : "It goes live as soon as you publish."
                        : publishesDirectly
                          ? "Claiming a bonus sends it to our team for review before students can find it."
                          : "Our team reviews it before students can find it. Unlisted content goes live without review."}
                    </p>
                    <div className={styles.verdictActions}>
                      <Button size="lg" onClick={handlePublish} disabled={isPublishing}>
                        {goesLiveNow
                          ? (isPublishing ? "Publishing..." : isUnlisted ? "Publish as unlisted" : "Publish")
                          : (isPublishing ? "Submitting..." : "Submit for review")}
                      </Button>
                    </div>
                    {!isLiveTest && !isUnlisted && (
                      <CreatorBonusClaimCard
                        type="mock_test"
                        id={packageId}
                        checked={claimBonus}
                        onCheckedChange={(on) => {
                          setClaimBonus(on);
                          if (on) setExamCampaignId(null);
                        }}
                        examCampaignId={examCampaignId}
                        onExamCampaignChange={pickExamBonus}
                        disabled={isPublishing}
                        onBrand
                      />
                    )}
                  </>
                )}
                {verdict === "blocked" && (
                  <>
                    <h2 id="review-verdict" className={styles.verdictTitle}>
                      {plural(failCount, "check")} to fix
                    </h2>
                    <p className={styles.verdictBody}>
                      You can {goesLiveNow ? "publish" : "submit for review"} once every required check below passes.
                    </p>
                  </>
                )}
                {verdict === "capped" && (
                  <>
                    <h2 id="review-verdict" className={styles.verdictTitle}>
                      Publish limit reached
                    </h2>
                    <p className={styles.verdictBody}>
                      This {kindLabel} passes every check, but{" "}
                      {capMessage ? capMessage.charAt(0).toLowerCase() + capMessage.slice(1) : ""}
                    </p>
                    <div className={styles.verdictActions}>
                      {canUpgrade && (
                        <Button asChild size="lg">
                          <Link to="/teacher/subscription">Upgrade plan</Link>
                        </Button>
                      )}
                      <Button size="lg" variant="outline" disabled>
                        {goesLiveNow ? "Publish" : "Submit for review"}
                      </Button>
                    </div>
                  </>
                )}
              </div>

              {/* Visibility is set here, beside the publish action, not during creation. */}
              <ContentVisibilityPanel
                variant="inline"
                className={styles.visibility}
                contentType={isLiveTest && liveTest ? "live_test" : "mock_test"}
                contentId={isLiveTest && liveTest ? liveTest.id : packageId}
              />

              <div className={styles.checks}>
                <div className={styles.checksHeader}>
                  <h3>Checks</h3>
                  <span>{passCount} of {checks.length} passed</span>
                </div>
                <ul className={styles.checkList}>
                  {checks.map((check) => (
                    <li key={check.id} className={`${styles.check} ${CHECK_CLASS[check.state]}`}>
                      <span className={styles.checkIcon}>{CHECK_ICON[check.state]}</span>
                      <div className={styles.checkBody}>
                        <p className={styles.checkLabel}>
                          <span className={styles.srOnly}>{CHECK_STATUS[check.state]}: </span>
                          {check.label}
                        </p>
                        {check.note && <p className={styles.checkNote}>{check.note}</p>}
                        {check.items && check.items.length > 0 && (
                          <ul className={styles.checkItems}>
                            {check.items.map((item) => (
                              <li key={item.id}>
                                <span>{item.detail ? `${item.title}: ${item.detail}` : item.title}</span>
                                <Link
                                  to={item.to}
                                  className={styles.fixLink}
                                  aria-label={`${item.fixLabel} in ${item.title}`}
                                >
                                  {item.fixLabel}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                        {check.action && (
                          <Link to={check.action.to} className={styles.fixLink}>
                            {check.action.label}
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>

          <div className={styles.content}>
            <div className={styles.sheet}>
              {isLiveTest && liveTest && (
                <section className={styles.block} aria-labelledby="review-live">
                  <div className={styles.blockHeader}>
                    <h2 id="review-live">Live test</h2>
                  </div>
                  <dl className={styles.facts}>
                    <div>
                      <dt>Starts</dt>
                      <dd>{formatDateTime(liveTest.startTime)}</dd>
                    </div>
                    <div>
                      <dt>Registration closes</dt>
                      <dd>{formatDateTime(liveTest.registrationDeadline)}</dd>
                    </div>
                    <div>
                      <dt>Seats</dt>
                      <dd>{liveTest.maxSeats} students</dd>
                    </div>
                    <div>
                      <dt>Entry fee</dt>
                      <dd>{liveTest.price === 0 ? "Free" : formatInr(liveTest.price)}</dd>
                    </div>
                    {liveTest.hasPrizes && (
                      <>
                        <div>
                          <dt>Prize pool</dt>
                          <dd>{formatInr(liveTest.totalPrizePool)}</dd>
                        </div>
                        <div>
                          <dt>Prizes</dt>
                          <dd>
                            1st {formatInr(liveTest.firstPrize)}, 2nd {formatInr(liveTest.secondPrize)}, 3rd{" "}
                            {formatInr(liveTest.thirdPrize)}
                          </dd>
                        </div>
                      </>
                    )}
                  </dl>
                </section>
              )}

              <section className={styles.block} data-tone="lavender" aria-labelledby="review-listing">
                <div className={styles.blockHeader}>
                  <h2 id="review-listing">Storefront listing</h2>
                  <Button asChild variant="outline" size="sm">
                    <Link to={basicInfoLink} aria-label="Edit storefront listing">
                      <Edit size={14} /> Edit
                    </Link>
                  </Button>
                </div>

                <div className={styles.listing}>
                  <div className={styles.thumb}>
                    {testPackage.thumbnailUrl ? (
                      <img src={testPackage.thumbnailUrl} alt="Listing thumbnail" width={600} height={338} />
                    ) : (
                      <div className={styles.thumbEmpty}>
                        <ImageOff size={22} aria-hidden="true" />
                        <span>No thumbnail</span>
                      </div>
                    )}
                  </div>
                  <div className={styles.listingMeta}>
                    {(testPackage.examName || testPackage.language) && (
                      <div className={styles.badges}>
                        {testPackage.examName && <Badge variant="default">{testPackage.examName}</Badge>}
                        {testPackage.language && <Badge variant="secondary">{testPackage.language}</Badge>}
                      </div>
                    )}
                    <h3 className={styles.listingTitle}>{testPackage.title}</h3>
                    <p className={styles.price}>
                      {price === 0 ? "Free" : formatInr(salePrice ?? price)}
                      {salePrice !== null && (
                        <>
                          <s className={styles.priceWas}>{formatInr(price)}</s>
                          <span className={styles.priceOff}>
                            {Math.round(((price - salePrice) / price) * 100)}% off
                          </span>
                        </>
                      )}
                    </p>
                    {testPackage.description ? (
                      <p className={styles.listingDescription}>{testPackage.description}</p>
                    ) : (
                      <p className={styles.muted}>No short description yet.</p>
                    )}
                  </div>
                </div>

                {(whatYouLearn.length > 0 || requirements.length > 0) && (
                  <div className={styles.listColumns}>
                    {whatYouLearn.length > 0 && (
                      <div data-tone="mint">
                        <h3 className={styles.subheading}>What you'll master</h3>
                        <ul className={styles.bullets}>
                          {whatYouLearn.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {requirements.length > 0 && (
                      <div data-tone="butter">
                        <h3 className={styles.subheading}>Requirements</h3>
                        <ul className={styles.bullets}>
                          {requirements.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {longDescription && (
                  <details className={styles.longDescription}>
                    <summary>
                      Detailed description
                      <ChevronDown size={16} className={styles.summaryIcon} aria-hidden="true" />
                    </summary>
                    <div
                      className={styles.prose}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(longDescription) }}
                    />
                  </details>
                )}
              </section>

              <section className={styles.block} data-tone="mint" aria-labelledby="review-tests">
                <div className={styles.blockHeader}>
                  <h2 id="review-tests">
                    {orderedItems.length === 0 ? (
                      "Tests"
                    ) : (
                      <button
                        type="button"
                        className={styles.sectionToggle}
                        aria-expanded={testsOpen}
                        aria-controls="review-test-list"
                        onClick={() => setTestsOpen((open) => !open)}
                      >
                        Tests
                        <span className={styles.sectionCount}>{orderedItems.length}</span>
                        <ChevronDown size={18} className={styles.summaryIcon} aria-hidden="true" />
                      </button>
                    )}
                  </h2>
                  <Button asChild variant="outline" size="sm">
                    <Link to={testItemsLink} aria-label="Edit tests">
                      <Edit size={14} /> Edit
                    </Link>
                  </Button>
                </div>

                {orderedItems.length === 0 ? (
                  <p className={styles.muted}>No tests in this {kindLabel} yet.</p>
                ) : (
                  <>
                    {/* Collapsing hides only the rows; the total stays in view. */}
                    <ol id="review-test-list" className={styles.testList} hidden={!testsOpen}>
                      {orderedItems.map((item, index) => {
                        const duration = effectiveDuration(item);
                        const issues = itemIssues(item);
                        // Every test in a free series is open, so a per-test Free tag says nothing there.
                        const showFreeTag = item.isFree && !testPackage?.isFree;
                        const hasNotes =
                          showFreeTag || item.subjectWiseTiming || item.questionWiseTiming || !!item.scheduledDate;
                        return (
                          <li
                            key={item.id}
                            className={`${styles.testRow} ${issues.length > 0 ? styles.testRowBlocked : ""}`}
                          >
                            <span className={styles.testNumber} aria-hidden="true">{index + 1}</span>
                            <div className={styles.testMain}>
                              <p className={styles.testTitle}>{item.title}</p>
                              {hasNotes && (
                                <div className={styles.testNotes}>
                                  {showFreeTag && <span className={styles.freeTag}>Free</span>}
                                  {item.subjectWiseTiming && <span>Timed per subject</span>}
                                  {item.questionWiseTiming && <span>Timed per question</span>}
                                  {item.scheduledDate && <span>Scheduled for {formatDateTime(item.scheduledDate)}</span>}
                                </div>
                              )}
                              {issues.map((issue) => (
                                <p key={issue} className={styles.testIssue}>
                                  <AlertTriangle size={14} aria-hidden="true" /> {issue}
                                </p>
                              ))}
                            </div>
                            <div className={styles.testStats}>
                              <span>{plural(item.questionsCount, "question")}</span>
                              <span>{duration === 0 ? "No time limit" : `${duration} min`}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                    <div className={styles.testTotals}>
                      <span className={styles.testTotalsLabel}>Total</span>
                      <div className={styles.testStats}>
                        <span>{plural(totalQuestions, "question")}</span>
                        <span>{totalMinutes === null ? "" : `${totalMinutes} min`}</span>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </div>

            <div className={styles.navigation}>
              <Button asChild variant="outline">
                <Link to={testItemsLink}>
                  <ChevronLeft size={16} /> Previous
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Page;
