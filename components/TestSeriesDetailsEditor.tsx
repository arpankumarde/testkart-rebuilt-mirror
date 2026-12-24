import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { z } from "zod";
import { toast } from "sonner";
import { Gift, IndianRupee, Plus, X } from "lucide-react";
import { ExamMultiPicker } from "./ExamMultiPicker";
import { LanguageMultiPicker } from "./LanguageMultiPicker";
import {
  Form,
  FormControl,
  FormDescription,
  FormItem,
  FormLabel,
  FormMessage,
  useForm,
} from "./Form";
import { Input } from "./Input";
import { minPriceHint } from "../helpers/minimumPrice";
import { dropLeadingZeros } from "../helpers/dropLeadingZeros";
import { seriesDiscountError } from "../helpers/testSeriesPricing";
import { Textarea } from "./Textarea";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { ThumbnailUploader } from "./ThumbnailUploader";
import { TestSeriesSteps } from "./TestSeriesSteps";
import { TestSeriesCardPreview } from "./TestSeriesCardPreview";
import { AIRewriteButton } from "./AIRewriteButton";
import { EarningsEstimate } from "./EarningsEstimate";
import { AIListGenerateButton } from "./AIListGenerateButton";
import { RichTextEditor } from "./RichTextEditor";
import { AccessPlansPanel } from "./AccessPlansPanel";
import { useTeacherTestItemsQuery, useTeacherTestsQuery } from "../helpers/useTeacherTestsQuery";
import { useTeacherTestMutations } from "../helpers/useTeacherTestMutations";
import { useAdminContentEdit } from "../helpers/useAdminContentEdit";
import { getItemExamNames, MAX_ITEM_EXAMS } from "../helpers/itemExams";
import { itemLanguages, MAX_ITEM_LANGUAGES } from "../helpers/itemLanguages";
import { hasSeriesBio, isRealExamName } from "../helpers/bonusProductDetails";
import { buildPublicAssetUrl } from "../helpers/shareLinks";
import {
  dropBlankEntries,
  isBlankHtml,
  parseStringList,
  pickFirstIssue,
} from "../helpers/testSeriesEditing";
import type { TeacherTest } from "../endpoints/teacher/tests/list_GET.schema";
import { noEmoji } from "../helpers/emojiText";
import { useUnsavedChangesGuard } from "../helpers/useUnsavedChangesGuard";
import styles from "./TestSeriesDetailsEditor.module.css";

const SHORT_BIO_MAX = 200;

// List rows may be blank while the teacher is still typing. Blank rows are
// dropped on save instead of failing a per-row rule no message could show.
const formSchema = z
  .object({
    title: noEmoji(z.string().trim().min(3, "Use at least 3 characters.")),
    examNames: z.array(z.string()).max(MAX_ITEM_EXAMS, `Pick up to ${MAX_ITEM_EXAMS} exams.`),
    languages: z
      .array(z.string())
      .min(1, "Pick at least one language, or type your own.")
      .max(MAX_ITEM_LANGUAGES, `Pick up to ${MAX_ITEM_LANGUAGES} languages.`),
    description: z
      .string()
      .trim()
      .min(10, "Write at least 10 characters.")
      .max(SHORT_BIO_MAX, `Keep it to ${SHORT_BIO_MAX} characters.`),
    isFree: z.boolean(),
    price: z.number({ invalid_type_error: "Enter a price." }).min(0, "Price cannot be negative."),
    discountPrice: z
      .number({ invalid_type_error: "Enter a number or leave it empty." })
      .min(0, "Discounted price cannot be negative.")
      .nullable(),
    whatYouLearn: z.array(z.string()),
    requirements: z.array(z.string()),
    longDescription: z.string(),
    thumbnailUrl: z.string(),
    thumbnailFileId: z.string().nullable(),
  })
  .refine((v) => !v.isFree || (v.price === 0 && !v.discountPrice), {
    message: "A free series has no price or discount.",
    path: ["isFree"],
  })
  .superRefine((v, ctx) => {
    const message = v.isFree ? null : seriesDiscountError(v.price, v.discountPrice);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["discountPrice"] });
  });

type FormValues = z.infer<typeof formSchema>;

const EMPTY_VALUES: FormValues = {
  title: "",
  examNames: [],
  languages: [],
  description: "",
  isFree: false,
  price: 0,
  discountPrice: null,
  whatYouLearn: [],
  requirements: [],
  longDescription: "",
  thumbnailUrl: "",
  thumbnailFileId: null,
};

const FIELD_ORDER = [
  "title", "examNames", "languages", "description", "price", "discountPrice", "isFree",
  "whatYouLearn", "requirements", "longDescription", "thumbnailUrl",
];

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  examNames: "Exams",
  languages: "Languages",
  description: "Short bio",
  price: "Price",
  discountPrice: "Discounted price",
  isFree: "Free series",
  whatYouLearn: "What students will master",
  requirements: "Requirements",
  longDescription: "Full description",
  thumbnailUrl: "Thumbnail",
};

type ListField = "whatYouLearn" | "requirements";

const toFormValues = (series: TeacherTest): FormValues => ({
  title: series.title ?? "",
  examNames: getItemExamNames(series).filter(isRealExamName),
  languages: itemLanguages(series),
  description: series.description ?? "",
  isFree: !!series.isFree,
  price: series.isFree ? 0 : Number(series.price) || 0,
  discountPrice: series.isFree || series.discountPrice == null ? null : Number(series.discountPrice),
  whatYouLearn: parseStringList(series.whatYouLearn),
  requirements: parseStringList(series.requirements),
  longDescription: series.longDescription ?? "",
  thumbnailUrl: series.thumbnailUrl ?? "",
  thumbnailFileId: series.thumbnailFileId ?? null,
});

/*
 * Edits one test series' details, pricing and storefront copy. The teacher page
 * goes on to the review step after a save; inside the admin panel the editor
 * stays put and Cancel returns to the admin page.
 */
export const TestSeriesDetailsEditor = ({ testId }: { testId: number }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const adminEdit = useAdminContentEdit();
  const rootClass = adminEdit ? styles.embedded : `${styles.page} tk-flow`;

  // Refetch on arrival: the form is seeded once from this data, so it has to be current.
  const {
    data: tests,
    isFetching: isTestsFetching,
    isError: isTestsError,
    refetch: refetchTests,
  } = useTeacherTestsQuery({ refetchOnMount: "always" });
  const testPackage = tests?.find((t) => t.id === testId);

  // Real item titles give the storefront copy buttons something to write from.
  const { data: testItemsForContext } = useTeacherTestItemsQuery(testId);
  const itemTitles = testItemsForContext?.map((item) => item.title).filter(Boolean) ?? [];
  const aiSubjects = itemTitles.length > 0 ? itemTitles : undefined;

  const { useUpdateTestMutation } = useTeacherTestMutations();
  const updateTestMutation = useUpdateTestMutation();

  const form = useForm({ schema: formSchema, defaultValues: EMPTY_VALUES });
  const { values, setValues } = form;

  const [seededTestId, setSeededTestId] = useState<number | null>(null);
  const [baseline, setBaseline] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  // The paid price from before a switch to Free, put back if the teacher switches again.
  const paidPriceRef = useRef<{ price: number; discountPrice: number | null } | null>(null);

  // Seed once per series, after the arrival refetch settles. A later refetch
  // (a mutation elsewhere invalidating the list) must never overwrite edits.
  useEffect(() => {
    if (!testPackage || isTestsFetching || seededTestId === testId) return;
    const seeded = toFormValues(testPackage);
    setValues(seeded);
    setBaseline(JSON.stringify(seeded));
    setSeededTestId(testId);
  }, [testId, testPackage, isTestsFetching, seededTestId, setValues]);

  const isSeeded = seededTestId === testId;
  const isDirty = isSeeded && JSON.stringify(values) !== baseline;
  const isSaving = updateTestMutation.isPending;
  // Saving mid-upload would store the series without the new thumbnail and leave the page.
  const [isThumbnailUploading, setIsThumbnailUploading] = useState(false);

  // Covers the step track, the sidebar and Go back as well as closing the tab: an uploaded
  // thumbnail is only kept once the form is saved.
  const unsavedGuard = useUnsavedChangesGuard(
    isDirty || isThumbnailUploading,
    isThumbnailUploading
      ? "The thumbnail is still uploading. If you leave now, it is lost."
      : "Your changes to this series, including a new thumbnail, are not saved yet. If you leave now, they are lost."
  );

  const exitPath = adminEdit ? adminEdit.exitTo : `/teacher/create-test/${testId}/review`;
  const listPath = adminEdit ? adminEdit.exitTo : "/teacher/test-series";

  const leave = (to: string = exitPath) => unsavedGuard.leave(to);
  // Details comes after the tests and questions, so Go back returns to them.
  const goBack = () => leave(adminEdit ? exitPath : `/teacher/create-test/${testId}/test-items`);

  // Scrolls a field to the middle of the view and focuses its first control. An
  // empty list has no input yet, so its Add item button takes focus instead.
  const revealField = (field: string) => {
    const wrapper = formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`);
    if (!wrapper) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    wrapper.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    const target =
      wrapper.querySelector<HTMLElement>(
        "input:not([disabled]):not([type='file']), textarea:not([disabled]), [contenteditable='true']"
      ) ??
      wrapper.querySelector<HTMLElement>("[data-list-add]") ??
      wrapper.querySelector<HTMLElement>("button:not([disabled])");
    target?.focus({ preventScroll: true });
  };

  // Deep links name a field in ?focus= - the review step's "Add thumbnail" sends
  // thumbnailUrl. Reveal it once, after the seeded form has laid out.
  const focusField = searchParams.get("focus");
  const focusHandledRef = useRef(false);
  useEffect(() => {
    if (!isSeeded || focusHandledRef.current || !focusField || !FIELD_ORDER.includes(focusField)) return;
    const timer = window.setTimeout(() => {
      focusHandledRef.current = true;
      revealField(focusField);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isSeeded, focusField]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (isThumbnailUploading) {
      toast.info("The thumbnail is still uploading. Save again once it finishes.");
      return;
    }

    const result = formSchema.safeParse(values);
    if (!result.success) {
      form.validateForm();
      const issue = pickFirstIssue(result.error.issues, FIELD_ORDER);
      if (issue) {
        const field = String(issue.path[0] ?? "");
        toast.error(`${FIELD_LABELS[field] ?? "Series details"}: ${issue.message}`);
        revealField(field);
      }
      return;
    }

    const v = result.data;
    const savedSnapshot = JSON.stringify(values);
    const payload = {
        testId,
        title: v.title,
        description: v.description,
        examName: v.examNames[0] ?? null,
        examNames: v.examNames,
        languages: v.languages,
        isFree: v.isFree,
        price: v.isFree ? 0 : v.price,
        discountPrice: v.isFree ? null : v.discountPrice,
        whatYouLearn: dropBlankEntries(v.whatYouLearn),
        requirements: dropBlankEntries(v.requirements),
        longDescription: isBlankHtml(v.longDescription) ? null : v.longDescription,
        thumbnailUrl: v.thumbnailUrl || null,
        thumbnailFileId: v.thumbnailFileId || null,
    };
    updateTestMutation.mutate(
      payload,
      {
        onSuccess: () => {
          setBaseline(savedSnapshot);
          toast.success("Series details saved.");
          if (!adminEdit) navigate(exitPath);
        },
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : "Could not save the series details."),
      }
    );
  };

  const setAccess = (isFree: boolean) =>
    setValues((p) => {
      if (p.isFree === isFree) return p;
      if (isFree) {
        paidPriceRef.current = { price: p.price, discountPrice: p.discountPrice };
        return { ...p, isFree: true, price: 0, discountPrice: null };
      }
      const paid = paidPriceRef.current;
      return {
        ...p,
        isFree: false,
        price: paid?.price ?? p.price,
        discountPrice: paid?.discountPrice ?? p.discountPrice,
      };
    });

  const updateListRow = (key: ListField, index: number, text: string) =>
    setValues((p) => {
      const next = [...p[key]];
      next[index] = text;
      return { ...p, [key]: next };
    });

  const removeListRow = (key: ListField, index: number) =>
    setValues((p) => ({ ...p, [key]: p[key].filter((_, i) => i !== index) }));

  const addListRow = (key: ListField) =>
    setValues((p) => ({ ...p, [key]: [...p[key], ""] }));

  if (!isSeeded) {
    if (!isTestsFetching && !testPackage && (tests || isTestsError)) {
      const notFound = !!tests;
      return (
        <div className={rootClass}>
          {!adminEdit && (
            <TestSeriesSteps current="details" packageId={testId} back="/teacher/test-series" />
          )}
          <div className={styles.statePanel}>
            <h2>{notFound ? "This test series could not be found" : "Could not load this test series"}</h2>
            <p>
              {notFound
                ? "It may be in the Trash, or it belongs to another account."
                : "Check your connection and try again."}
            </p>
            {notFound ? (
              <Button asChild variant="outline">
                <Link to={listPath}>{adminEdit ? "Go back" : "Go to test series"}</Link>
              </Button>
            ) : (
              <Button variant="outline" onClick={() => refetchTests()}>
                Try again
              </Button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className={rootClass} aria-busy="true">
        {!adminEdit && <TestSeriesSteps current="details" packageId={testId} back={goBack} />}
        <div className={styles.workspace}>
          <div className={styles.grid}>
            <div className={styles.sheetSkeleton}>
              <Skeleton style={{ height: "2.5rem" }} />
              <Skeleton style={{ height: "2.5rem" }} />
              <Skeleton style={{ height: "6rem" }} />
              <Skeleton style={{ height: "2.5rem" }} />
            </div>
            <Skeleton style={{ height: "28rem", borderRadius: "var(--radius-lg)" }} />
          </div>
        </div>
      </div>
    );
  }

  const bioLength = values.description.length;
  const bioTooLong = bioLength > SHORT_BIO_MAX;
  const highlights = dropBlankEntries(values.whatYouLearn)?.length ?? 0;
  const requirementCount = dropBlankEntries(values.requirements)?.length ?? 0;
  const primaryExam = values.examNames[0] ?? "";
  const languageText = values.languages.join(", ");

  const checklist = [
    { field: "title", label: "Title", done: values.title.trim().length >= 3 },
    { field: "examNames", label: "Exam", done: values.examNames.length > 0 },
    { field: "languages", label: "Language", done: values.languages.length > 0 },
    { field: "description", label: "Short bio", done: hasSeriesBio(values.description) },
    { field: "whatYouLearn", label: "What students will master", done: highlights > 0 },
    { field: "requirements", label: "Requirements", done: requirementCount > 0 },
    { field: "longDescription", label: "Full description", done: !isBlankHtml(values.longDescription) },
    { field: "thumbnailUrl", label: "Thumbnail", done: values.thumbnailUrl !== "" },
  ];
  const gaps = checklist.filter((item) => !item.done);

  const isLive = !!testPackage?.isPublished;
  const publicUrl =
    testPackage && isLive && testPackage.slug ? buildPublicAssetUrl("test-series", testPackage.slug) : undefined;

  const renderList = (key: ListField, placeholder: string, emptyHint: string) => (
    <div className={styles.dynamicList}>
      {values[key].length === 0 && <p className={styles.dynamicListEmpty}>{emptyHint}</p>}
      {values[key].map((item, index) => (
        <div key={index} className={styles.dynamicListRow}>
          <Input
            placeholder={placeholder}
            value={item}
            aria-label={`${FIELD_LABELS[key]} ${index + 1}`}
            onChange={(e) => updateListRow(key, index, e.target.value)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-md"
            onClick={() => removeListRow(key, index)}
            aria-label={`Remove ${FIELD_LABELS[key].toLowerCase()} ${index + 1}`}
          >
            <X size={16} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={styles.dynamicListAdd}
        onClick={() => addListRow(key)}
        data-list-add
      >
        <Plus size={16} /> Add item
      </Button>
    </div>
  );

  return (
    <>
      {!adminEdit && (
        <Helmet>
          <title>Edit series details | Testkart</title>
          <meta name="description" content="Edit the details, pricing and storefront copy of your test series." />
        </Helmet>
      )}
      <div className={rootClass}>
        {!adminEdit && <TestSeriesSteps current="details" packageId={testId} back={goBack} />}

        <Form {...form}>
          <form ref={formRef} onSubmit={handleSubmit} className={styles.workspace} noValidate>
            <div className={styles.grid}>
              <div className={styles.mainColumn}>
                <div className={styles.sheet}>
                  <section className={styles.block} aria-labelledby="series-basics-title">
                    <div className={styles.blockGuide}>
                      <h2 id="series-basics-title" className={styles.blockTitle}>Basics</h2>
                      <p className={styles.blockHint}>What students see when they browse.</p>
                    </div>

                    <div className={styles.blockFields}>
                      <FormItem name="title" data-field="title">
                        <div className={styles.labelWithAI}>
                          <FormLabel>Title</FormLabel>
                          <AIRewriteButton
                            field="title"
                            contentType="test"
                            currentValue={values.title}
                            context={{ examName: primaryExam || undefined, language: languageText || undefined }}
                            onAccept={(suggestion) => setValues((p) => ({ ...p, title: suggestion }))}
                          />
                        </div>
                        <FormControl>
                          <Input
                            placeholder="e.g., SSC CGL Tier 1 Full Mock Tests"
                            value={values.title}
                            onChange={(e) => setValues((p) => ({ ...p, title: e.target.value }))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>

                      <div className={styles.row}>
                        <FormItem name="examNames" data-field="examNames">
                          <FormLabel>Exams</FormLabel>
                          <FormControl>
                            <ExamMultiPicker
                              value={values.examNames}
                              onChange={(examNames) => setValues((p) => ({ ...p, examNames }))}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>

                        <FormItem name="languages" data-field="languages">
                          <FormLabel>Languages</FormLabel>
                          <FormControl>
                            <LanguageMultiPicker
                              value={values.languages}
                              onChange={(languages) => setValues((p) => ({ ...p, languages }))}
                              placeholder="e.g., English, Hindi"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      </div>

                      <FormItem name="description" data-field="description">
                        <div className={styles.labelWithAI}>
                          <FormLabel>Short bio</FormLabel>
                          <AIRewriteButton
                            field="shortDescription"
                            contentType="test"
                            currentValue={values.description}
                            allowEmpty
                            context={{
                              examName: primaryExam || undefined,
                              language: languageText || undefined,
                              title: values.title || undefined,
                              subjects: aiSubjects,
                            }}
                            onAccept={(suggestion) => setValues((p) => ({ ...p, description: suggestion }))}
                          />
                        </div>
                        <FormControl>
                          <Textarea
                            placeholder="A line or two about what this series covers"
                            rows={3}
                            maxLength={SHORT_BIO_MAX}
                            value={values.description}
                            onChange={(e) => setValues((p) => ({ ...p, description: e.target.value }))}
                          />
                        </FormControl>
                        <FormDescription className={bioTooLong ? styles.counterOver : undefined}>
                          {bioLength}/{SHORT_BIO_MAX} characters
                          {bioTooLong ? ` - shorten it by ${bioLength - SHORT_BIO_MAX} to save` : ""}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    </div>
                  </section>

                  <section className={styles.block} aria-labelledby="series-pricing-title">
                    <div className={styles.blockGuide}>
                      <h2 id="series-pricing-title" className={styles.blockTitle}>Pricing</h2>
                      <p className={styles.blockHint}>
                        {isLive ? "Price changes apply to new purchases." : "You can change this at any time."}
                      </p>
                    </div>

                    <div className={styles.blockFields}>
                      <FormItem name="isFree" data-field="isFree">
                        <FormLabel id="series-access-label" htmlFor={undefined}>
                          Access
                        </FormLabel>
                        <div className={styles.access} role="radiogroup" aria-labelledby="series-access-label">
                          <input
                            type="radio"
                            id="series-access-paid"
                            name="series-access"
                            className={styles.accessInput}
                            checked={!values.isFree}
                            onChange={() => setAccess(false)}
                            aria-describedby="series-access-paid-hint"
                          />
                          <label htmlFor="series-access-paid" className={styles.accessOption}>
                            <span className={styles.accessIcon} aria-hidden="true">
                              <IndianRupee size={18} />
                            </span>
                            <span className={styles.accessText}>
                              <span className={styles.accessTitle}>Paid</span>
                              <span id="series-access-paid-hint" className={styles.accessHint}>
                                Students pay once to unlock the full series.
                              </span>
                            </span>
                            <span className={styles.accessDot} aria-hidden="true" />
                          </label>
                          <input
                            type="radio"
                            id="series-access-free"
                            name="series-access"
                            className={styles.accessInput}
                            checked={values.isFree}
                            onChange={() => setAccess(true)}
                            aria-describedby="series-access-free-hint"
                          />
                          <label htmlFor="series-access-free" className={styles.accessOption}>
                            <span className={styles.accessIcon} aria-hidden="true">
                              <Gift size={18} />
                            </span>
                            <span className={styles.accessText}>
                              <span className={styles.accessTitle}>Free</span>
                              <span id="series-access-free-hint" className={styles.accessHint}>
                                Students enrol without paying.
                              </span>
                            </span>
                            <span className={styles.accessDot} aria-hidden="true" />
                          </label>
                        </div>
                        <FormMessage />
                      </FormItem>

                      {!values.isFree && (
                        <div className={styles.row}>
                          <FormItem name="price" data-field="price">
                            <FormLabel>Price (₹)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={0}
                                placeholder="e.g., 299"
                                value={values.price}
                                onChange={(e) => {
                                  const price = Number(dropLeadingZeros(e.target));
                                  setValues((p) => ({ ...p, price }));
                                }}
                              />
                            </FormControl>
                            <FormDescription>{minPriceHint("test")}</FormDescription>
                            <FormMessage />
                          </FormItem>

                          <FormItem name="discountPrice" data-field="discountPrice">
                            <FormLabel>Discounted price (₹)</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min={0}
                                placeholder="Optional"
                                value={values.discountPrice ?? ""}
                                onChange={(e) => {
                                  const typed = dropLeadingZeros(e.target);
                                  setValues((p) => ({ ...p, discountPrice: typed === "" ? null : Number(typed) }));
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        </div>
                      )}
                      {!values.isFree && (
                        <EarningsEstimate price={values.price} discountPrice={values.discountPrice} unit="sale" />
                      )}
                    </div>
                    {!values.isFree && <AccessPlansPanel contentType="mock_test" contentId={testId} />}
                  </section>

                  <section className={styles.block} aria-labelledby="series-storefront-title">
                    <div className={styles.blockGuide}>
                      <h2 id="series-storefront-title" className={styles.blockTitle}>Storefront details</h2>
                      <p className={styles.blockHint}>Optional. Anything left empty stays hidden on the series page.</p>
                    </div>

                    <div className={`${styles.blockFields} ${styles.blockFieldsLoose}`}>
                      <div className={styles.listPair}>
                        <FormItem name="whatYouLearn" data-field="whatYouLearn" className={styles.listCard}>
                          <div className={styles.labelWithAI}>
                            <FormLabel>What students will master</FormLabel>
                            <AIListGenerateButton
                              field="whatYouLearn"
                              context={{
                                title: values.title || undefined,
                                examName: primaryExam || undefined,
                                shortDescription: values.description || undefined,
                                longDescription: values.longDescription || undefined,
                                subjects: aiSubjects,
                                existingItems: dropBlankEntries(values.whatYouLearn) ?? [],
                              }}
                              onGenerate={(items) =>
                                setValues((p) => ({ ...p, whatYouLearn: [...(dropBlankEntries(p.whatYouLearn) ?? []), ...items] }))
                              }
                            />
                          </div>
                          {renderList(
                            "whatYouLearn",
                            "e.g., Master every topic in the syllabus",
                            "List the skills and outcomes students walk away with."
                          )}
                          <FormMessage />
                        </FormItem>

                        <FormItem name="requirements" data-field="requirements" className={styles.listCard}>
                          <div className={styles.labelWithAI}>
                            <FormLabel>Requirements</FormLabel>
                            <AIListGenerateButton
                              field="requirements"
                              context={{
                                title: values.title || undefined,
                                examName: primaryExam || undefined,
                                shortDescription: values.description || undefined,
                                longDescription: values.longDescription || undefined,
                                subjects: aiSubjects,
                                existingItems: dropBlankEntries(values.requirements) ?? [],
                              }}
                              onGenerate={(items) =>
                                setValues((p) => ({ ...p, requirements: [...(dropBlankEntries(p.requirements) ?? []), ...items] }))
                              }
                            />
                          </div>
                          {renderList(
                            "requirements",
                            "e.g., Basic understanding of the exam syllabus",
                            "List anything students should know or have before they start."
                          )}
                          <FormMessage />
                        </FormItem>
                      </div>

                      <FormItem name="longDescription" data-field="longDescription">
                        <div className={styles.labelWithAI}>
                          <FormLabel>Full description</FormLabel>
                          <AIRewriteButton
                            field="description"
                            contentType="test"
                            currentValue={values.longDescription}
                            allowEmpty
                            context={{
                              examName: primaryExam || undefined,
                              language: languageText || undefined,
                              title: values.title || undefined,
                              subjects: aiSubjects,
                            }}
                            onAccept={(suggestion) => setValues((p) => ({ ...p, longDescription: suggestion }))}
                          />
                        </div>
                        <FormControl>
                          <RichTextEditor
                            placeholder="Describe the series in full"
                            value={values.longDescription}
                            onChange={(html) => setValues((p) => ({ ...p, longDescription: html }))}
                            disableMediaUpload
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>

                      <FormItem name="thumbnailUrl" data-field="thumbnailUrl" className={styles.thumbnailField}>
                        <FormLabel>Thumbnail</FormLabel>
                        <FormControl>
                          <ThumbnailUploader
                            value={values.thumbnailUrl || undefined}
                            currentFileId={values.thumbnailFileId ?? undefined}
                            onChange={(url, fileId) => {
                              setValues((p) => ({ ...p, thumbnailUrl: url, thumbnailFileId: fileId || null }));
                              if (url) toast.info("Thumbnail uploaded. Press Save changes to keep it.");
                            }}
                            onUploadingChange={setIsThumbnailUploading}
                            folder="test-thumbnails"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    </div>
                  </section>
                </div>

                <div className={styles.saveBar}>
                  <p className={`${styles.saveNote} ${isDirty ? styles.saveNoteDirty : ""}`} aria-live="polite">
                    {isDirty
                      ? "You have unsaved changes."
                      : isLive
                        ? "This series is live. Saved changes show on the storefront right away."
                        : adminEdit
                          ? "Saving does not publish the series."
                          : "Nothing goes live until you publish the series."}
                  </p>
                  <Button type="button" variant="outline" onClick={() => leave()} disabled={isSaving}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isSaving || isThumbnailUploading}>
                    {isSaving ? "Saving..." : isThumbnailUploading ? "Uploading thumbnail..." : "Save changes"}
                  </Button>
                </div>
              </div>

              <aside className={styles.rail} aria-label="Storefront preview">
                <TestSeriesCardPreview
                  title={values.title}
                  examName={primaryExam}
                  languages={values.languages}
                  thumbnailUrl={values.thumbnailUrl}
                  creatorName={testPackage?.creatorName ?? null}
                  isFree={values.isFree}
                  price={values.price}
                  discountPrice={values.discountPrice}
                  testCount={Number(testPackage?.totalTests ?? testPackage?.testItemsCount ?? 0)}
                  freeTestCount={Number(testPackage?.freeTestsCount ?? 0)}
                  questionCount={Number(testPackage?.totalQuestions ?? 0)}
                  durationMinutes={
                    testPackage && testPackage.durationMinutes != null ? Number(testPackage.durationMinutes) : null
                  }
                  pageUrl={publicUrl}
                />

                <section className={styles.checklist} aria-labelledby="series-checklist-title">
                  <div className={styles.checklistHead}>
                    <h2 id="series-checklist-title" className={styles.checklistTitle}>Listing checklist</h2>
                    <span className={styles.checklistCount}>
                      {checklist.length - gaps.length} of {checklist.length}
                    </span>
                  </div>
                  <div className={styles.meter} aria-hidden="true">
                    {checklist.map((item) => (
                      <span
                        key={item.field}
                        className={item.done ? `${styles.meterStep} ${styles.meterStepDone}` : styles.meterStep}
                      />
                    ))}
                  </div>
                  {gaps.length > 0 ? (
                    <ul className={styles.gaps}>
                      {gaps.map((item) => (
                        <li key={item.field}>
                          <button
                            type="button"
                            className={styles.gapButton}
                            onClick={() => revealField(item.field)}
                            aria-label={`Add ${item.label.toLowerCase()}`}
                          >
                            <Plus size={14} aria-hidden="true" />
                            {item.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.checklistDone}>Every part of the listing is filled in.</p>
                  )}
                </section>
              </aside>
            </div>
          </form>
        </Form>
        {unsavedGuard.dialog}
      </div>
    </>
  );
};
