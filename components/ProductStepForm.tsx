import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Form, FormItem, FormLabel, FormControl, FormDescription, FormMessage, useForm } from './Form';
import { Input } from './Input';
import { lacksRequiredPreview, minPriceHint } from '../helpers/minimumPrice';
import { RichTextEditor } from './RichTextEditor';
import { Button } from './Button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './Select';
import { Checkbox } from './Checkbox';
import { Switch } from './Switch';
import { Spinner } from './Spinner';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './Collapsible';
import { TeacherFlowSteps, type TeacherFlowStep } from './TeacherFlowSteps';
import { FileUploader } from './FileUploader';
import { ThumbnailUploader } from './ThumbnailUploader';
import { ExamMultiPicker } from './ExamMultiPicker';
import { LanguageMultiPicker } from './LanguageMultiPicker';
import { itemLanguages } from '../helpers/itemLanguages';
import { useExamNameSuggestions } from '../helpers/useExamNameSuggestions';
import { addSuggestedExam, getItemExamNames, MAX_ITEM_EXAMS } from '../helpers/itemExams';
import { Skeleton } from './Skeleton';
import { useTeacherProductMutations } from '../helpers/useTeacherProductsQuery';
import { usePublishGoesLive } from '../helpers/usePublishGoesLive';
import { usePublishCap } from '../helpers/usePublishCap';
import { useSubscriptionUsageQuery } from '../helpers/useTeacherSubscription';
import { PublishCapNotice } from './PublishCapNotice';
import { useTeacherProductDetailsQuery } from '../helpers/useTeacherProductDetailsQuery';
import { useTeacherProductAnalyzePdf } from '../helpers/useTeacherProductAnalyzePdf';
import { useUploadLimits } from '../helpers/useUploadLimits';
import { useUnsavedChangesGuard } from '../helpers/useUnsavedChangesGuard';
import { uploadFileToR2, type UploadStatus } from '../helpers/useR2Upload';
import { parseErrorMessage } from '../helpers/parseErrorMessage';
import { DIGITAL_PRODUCT_CATEGORIES, defaultPreviewPages, filePreviewError, isRealFileUrl, PDF_UNREADABLE_MESSAGE, STUDY_NOTES_PDF_MAX_MB, withDefaultPreview } from '../helpers/digitalProductRules';
import { NOTE_TEXT_MAX_CHARS, textHasContent } from '../helpers/digitalProductFileTypes';
import { checkStudyNotesPdf } from '../helpers/studyNotesPdfCheck';
import { schema as createSchema } from '../endpoints/teacher/products/create_POST.schema';
import { postTeacherProductsPdfPageCount, PdfRejectedError } from '../endpoints/teacher/products/pdf-page-count_POST.schema';
import { Plus, ArrowUp, ArrowDown, X, Eye, Sparkles, AlertTriangle, AlertCircle, CheckCircle, FileText, RefreshCw, ChevronDown, ChevronUp, Upload, Pencil, AlignLeft, FolderPlus } from 'lucide-react';
import { AIRewriteButton } from './AIRewriteButton';
import { WithdrawReviewButton } from './WithdrawReviewButton';
import { ContentVisibilityPanel } from './ContentVisibilityPanel';
import { AccessPlansPanel } from './AccessPlansPanel';
import type { ContentVisibility } from '../helpers/schema';
import { useAdminContentEdit } from '../helpers/useAdminContentEdit';
import { noEmoji } from '../helpers/emojiText';
import { EarningsEstimate } from './EarningsEstimate';
import { productDiscountError, productDiscountPercent } from '../helpers/digitalProductPricing';

const LazyPdfReaderDialog = React.lazy(() => import('./PdfReaderDialog').then(m => ({ default: m.PdfReaderDialog })));
import styles from './ProductStepForm.module.css';

interface ProductStepFormProps {
  productId?: number;
  /** Create only: the visibility chosen above the form, sent with the new draft. */
  visibility?: ContentVisibility;
  /** Create only: shown at the top of the Details step (AI fill, visibility). */
  detailsIntro?: React.ReactNode;
  /** Create only: AI values, applied to the form each time a new object arrives. */
  aiInitialValues?: {
    title?: string;
    shortDescription?: string;
    description?: string;
    examName?: string;
    category?: string;
    language?: string;
    tags?: string[];
    suggestedPrice?: number;
  } | null;
}

const fileRowSchema = z.object({
  // Client-only row identity that async upload results are matched by. Never sent.
  clientKey: z.string().optional(),
  // The saved file row id, sent back so the server updates that row in place.
  id: z.number().int().positive().optional().nullable(),
  title: noEmoji(z.string().max(255, 'File title must be 255 characters or fewer.')),
  // Empty until the row's PDF is uploaded. Rows without a real file are not saved.
  fileUrl: z.string(),
  fileId: z.string().optional().nullable(),
  fileSizeBytes: z.number().int().min(0).optional().nullable(),
  pageCount: z.number().int().min(0).optional().nullable(),
  // Off for every new file until the teacher turns it on.
  previewEnabled: z.boolean().optional().default(false),
  previewPages: z.number().int().optional().nullable(),
  // Client key of the chapter the file sits in.
  sectionKey: z.string().optional().nullable(),
}).superRefine((file, ctx) => {
  if (isRealFileUrl(file.fileUrl) && !file.title.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: 'File title is required.' });
  }
  const previewError = isRealFileUrl(file.fileUrl)
    ? filePreviewError(file.title, file.previewEnabled, file.previewPages, file.pageCount)
    : null;
  if (previewError) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['previewPages'], message: previewError });
  }
});

// Chapters group PDFs and text notes, like course sections. `key` is a client
// id; saved chapters and texts also carry their row id.
const sectionRowSchema = z.object({
  key: z.string(),
  id: z.number().int().positive().optional().nullable(),
  title: noEmoji(z.string().max(255, 'Chapter names must be 255 characters or fewer.')),
}).superRefine((section, ctx) => {
  if (!section.title.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: 'Give this chapter a name.' });
  }
});

const textRowSchema = z.object({
  key: z.string(),
  id: z.number().int().positive().optional().nullable(),
  sectionKey: z.string(),
  title: noEmoji(z.string().max(255, 'Text titles must be 255 characters or fewer.')),
  content: z.string(),
  isPreview: z.boolean().optional().default(false),
}).superRefine((text, ctx) => {
  if (!text.title.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: 'Give this text a title.' });
  }
  if (!textHasContent(text.content)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['content'], message: 'Write the text, or remove it.' });
  } else if (text.content.length > NOTE_TEXT_MAX_CHARS) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['content'], message: 'This text is too long. Split it into smaller texts.' });
  }
});

const formSchema = createSchema.extend({
  tagsString: z.string().optional(),
  pdfUrl: z.string().optional(),
  examNames: z.array(z.string()).max(MAX_ITEM_EXAMS, `Pick up to ${MAX_ITEM_EXAMS} exams.`).optional().default([]),
  // Files are required to publish, not to save, so an empty list is valid.
  files: z.array(fileRowSchema).optional().default([]),
  sections: z.array(sectionRowSchema).optional().default([]),
  texts: z.array(textRowSchema).optional().default([]),
  // Keys of files and texts in display order; a chapter shows its own in this order.
  itemOrder: z.array(z.string()).optional().default([]),
}).omit({ tags: true });

type FormValues = z.infer<typeof formSchema>;
type FileRow = FormValues['files'][number];
type TextRow = FormValues['texts'][number];
type ChapterItem =
  | { kind: 'pdf'; key: string; sectionKey: string; file: FileRow; index: number }
  | { kind: 'text'; key: string; sectionKey: string; text: TextRow; index: number };

const FIRST_CHAPTER_KEY = 'chapter-1';

// Files and texts in display order. Keys missing from itemOrder (none in
// practice) go last so nothing can disappear from the builder.
const orderedItems = (v: Pick<FormValues, 'files' | 'texts' | 'itemOrder'>): ChapterItem[] => {
  const byKey = new Map<string, ChapterItem>();
  (v.files || []).forEach((file, index) => {
    if (file.clientKey) byKey.set(file.clientKey, { kind: 'pdf', key: file.clientKey, sectionKey: file.sectionKey || '', file, index });
  });
  (v.texts || []).forEach((text, index) => {
    byKey.set(text.key, { kind: 'text', key: text.key, sectionKey: text.sectionKey, text, index });
  });
  const seen = new Set<string>();
  const items: ChapterItem[] = [];
  for (const key of [...(v.itemOrder || []), ...byKey.keys()]) {
    const item = byKey.get(key);
    if (item && !seen.has(key)) {
      seen.add(key);
      items.push(item);
    }
  }
  return items;
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  shortDescription: 'Short description',
  description: 'Full description',
  price: 'Original price',
  discountPrice: 'Discounted price',
  category: 'Category',
  language: 'Language',
  languages: 'Languages',
  examName: 'Exam name',
  examNames: 'Exams',
  tagsString: 'Tags',
};

const FILES_TAB_FIELDS = new Set(['files', 'sections', 'texts', 'pageCount', 'allowDownload']);
// Optional fields the teacher form folds under "More details".
const MORE_DETAILS_FIELDS = new Set(['shortDescription', 'tagsString']);

// What counts as an unsaved change. Page counts are left out because they
// are filled in in the background after load.
const snapshotValues = (v: FormValues, isFree: boolean) =>
  JSON.stringify([
    v.title,
    v.description,
    v.shortDescription || '',
    isFree ? 0 : v.price,
    isFree ? null : v.discountPrice ?? null,
    v.category || '',
    v.languages ?? [],
    v.examNames ?? [],
    v.tagsString || '',
    !!v.allowDownload,
    v.thumbnailUrl || '',
    (v.files || [])
      .filter((f) => isRealFileUrl(f.fileUrl))
      .map((f) => [f.title, f.fileUrl, !!f.previewEnabled, f.previewEnabled ? f.previewPages ?? null : null, f.sectionKey ?? null]),
    (v.sections || []).map((s) => [s.key, s.title]),
    (v.texts || []).map((t) => [t.key, t.sectionKey, t.title, t.content, !!t.isPreview]),
    orderedItems(v).filter((item) => item.kind === 'text' || isRealFileUrl(item.file.fileUrl)).map((item) => item.key),
  ]);

// Uploads finish out of order, so results are matched to rows by this key
// rather than by array position.
const generateClientKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `f_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export const ProductStepForm: React.FC<ProductStepFormProps> = ({ productId, visibility, detailsIntro, aiInitialValues }) => {
  const navigate = useNavigate();
  const isEditMode = !!productId;
  // Inside the admin panel the form only saves; status changes stay on the admin preview page.
  const adminEdit = useAdminContentEdit();
  // Teachers get the step track, Paid/Free cards and folded optional fields;
  // the admin editor keeps its tabs and checkbox.
  const guided = !adminEdit;
  const exitTo = adminEdit?.exitTo ?? '/teacher/products';

  const [isSubmittingAction, setIsSubmittingAction] = useState<'save' | 'publish' | null>(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState('');
  const [isFormInitialized, setIsFormInitialized] = useState(false);
  // Text notes whose editor is open. New ones open straight away.
  const [openTextKeys, setOpenTextKeys] = useState<ReadonlySet<string>>(() => new Set());
  const toggleTextOpen = (key: string, open?: boolean) =>
    setOpenTextKeys((prev) => {
      const next = new Set(prev);
      if (open ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });
  const [extractedPdfText, setExtractedPdfText] = useState<string | null>(null);
  // PDFs come first: creating opens on Files, and editing opens there too
  // for a product with nothing uploaded yet.
  const [activeStepTab, setActiveStepTab] = useState<'details' | 'files'>(isEditMode ? 'details' : 'files');
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  // The prices typed before "Keep this free" was ticked, restored when unticked.
  const lastPriceRef = useRef<number>(0);
  const lastDiscountRef = useRef<number | null>(null);
  // Its own state rather than price === 0, so unticking always re-enables the
  // price input even while the price is still 0.
  const [isFreeChecked, setIsFreeChecked] = useState(true);
  const [replacing, setReplacing] = useState<{ clientKey: string; progress: number; checking: boolean; status?: UploadStatus } | null>(null);
  // Rows whose first PDF is still being checked or uploaded. Saving now would
  // drop them, so saving waits and leaving asks first.
  const [uploadingKeys, setUploadingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const setRowUploading = useCallback((key: string, busy: boolean) => {
    setUploadingKeys((prev) => {
      if (prev.has(key) === busy) return prev;
      const next = new Set(prev);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const isUploadingNew = uploadingKeys.size > 0;
  const [isThumbnailUploading, setIsThumbnailUploading] = useState(false);
  const isUploadBusy = isUploadingNew || isThumbnailUploading;
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceKeyRef = useRef<string | null>(null);
  const formRootRef = useRef<HTMLFormElement>(null);
  const [errorFocusTick, setErrorFocusTick] = useState(0);
  const baselineRef = useRef<string | null>(null);

  const { createProductMutation, updateProductMutation, publishProductMutation } = useTeacherProductMutations({ silent: true });
  const publishesDirectly = usePublishGoesLive('digital_product', productId, isEditMode ? undefined : visibility ?? 'public');
  const publishCap = usePublishCap('studyNote');
  // Thumbnails are an Individual-and-above feature; below that the field is not shown at all.
  const { data: planUsage } = useSubscriptionUsageQuery({ enabled: !adminEdit });
  const canAddThumbnail = !!adminEdit || !!planUsage?.limits.noteThumbnails;
  const analyzePdfMutation = useTeacherProductAnalyzePdf();
  const limits = useUploadLimits();
  const pdfMaxMb = Math.min(limits.digitalProductPdfMaxMb, STUDY_NOTES_PDF_MAX_MB);
  const {
    data: productDetails,
    isLoading: isDetailsLoading,
    error: detailsError,
    refetch: refetchDetails,
    isFetching: isDetailsFetching,
  } = useTeacherProductDetailsQuery(isEditMode ? productId : undefined);
  const isPublished = productDetails?.status === 'published';
  const isInReview = !isPublished && !!productDetails?.inReview;
  const { officialExams } = useExamNameSuggestions();

  const form = useForm({
    schema: formSchema,
    defaultValues: {
      title: '',
      description: '',
      shortDescription: '',
      price: 0,
      discountPrice: null,
      category: '',
      languages: [],
      examName: '',
      examNames: [],
      pageCount: 0,
      allowDownload: true,
      tagsString: '',
      thumbnailUrl: null,
      thumbnailFileId: null,
      // Create mode starts empty; edit mode fills this once details load.
      files: [],
      sections: [{ key: FIRST_CHAPTER_KEY, id: null, title: 'Chapter 1' }],
      texts: [],
      itemOrder: [],
    },
  });

  useEffect(() => {
    if (isEditMode && productDetails && !isFormInitialized) {
      let files = productDetails.files || [];
      // Legacy single-file products keep their file on pdfUrl with no file row,
      // and their preview as the product-wide count. Saving gives them a row.
      if (files.length === 0 && isRealFileUrl(productDetails.pdfUrl)) {
        const legacyPreview = productDetails.previewPages ?? 0;
        files = [{
          id: 0,
          title: productDetails.title || 'File 1',
          fileUrl: productDetails.pdfUrl,
          fileId: productDetails.pdfFileId,
          fileSizeBytes: productDetails.fileSizeBytes,
          pageCount: productDetails.pageCount,
          orderIndex: 0,
          previewEnabled: legacyPreview > 0,
          previewPages: legacyPreview > 0
            ? Math.min(legacyPreview, productDetails.pageCount || legacyPreview)
            : null,
          sectionId: null,
        }];
      }

      // Notes saved before chapters get one chapter holding every PDF; it is
      // created on the next save. A file added since by an older client
      // (the app, MCP) has no chapter and joins the last one.
      const sectionRows: { key: string; id: number | null; title: string }[] = (productDetails.sections ?? []).map((s) => ({
        key: `section-${s.id}`,
        id: s.id,
        title: s.title,
      }));
      if (sectionRows.length === 0) sectionRows.push({ key: FIRST_CHAPTER_KEY, id: null, title: 'Chapter 1' });
      const lastSectionKey = sectionRows[sectionRows.length - 1].key;
      const sectionKeyFor = (id: number | null) => sectionRows.find((s) => id !== null && s.id === id)?.key ?? lastSectionKey;
      const fileRows = files.map(f => ({
        clientKey: generateClientKey(),
        id: f.id > 0 ? f.id : null,
        title: f.title,
        fileUrl: f.fileUrl,
        fileId: f.fileId,
        fileSizeBytes: f.fileSizeBytes,
        pageCount: f.pageCount,
        previewEnabled: !!f.previewEnabled,
        previewPages: f.previewEnabled ? f.previewPages : null,
        sectionKey: sectionKeyFor(f.sectionId),
      }));
      const textRows = (productDetails.texts ?? []).map((t) => ({
        key: `text-${t.id}`,
        id: t.id,
        sectionKey: sectionKeyFor(t.sectionId),
        title: t.title,
        content: t.content,
        isPreview: t.isPreview,
      }));
      const itemOrder = [
        ...fileRows.map((row, i) => ({ key: row.clientKey, orderIndex: files[i].orderIndex })),
        ...textRows.map((row, i) => ({ key: row.key, orderIndex: productDetails.texts[i].orderIndex })),
      ]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((entry) => entry.key);

      const hasRealFiles = files.some((f: any) => isRealFileUrl(f.fileUrl));
      setActiveStepTab(hasRealFiles ? 'details' : 'files');
      setIsFreeChecked(productDetails.price === 0);
      if (productDetails.shortDescription || productDetails.tags?.length) setMoreDetailsOpen(true);

      const savedExamNames = getItemExamNames(productDetails);
      form.setValues({
        title: productDetails.title,
        description: productDetails.description || '',
        shortDescription: productDetails.shortDescription || '',
        price: productDetails.price,
        discountPrice: productDetails.discountPrice ?? null,
        category: productDetails.category || '',
        languages: itemLanguages(productDetails),
        examName: savedExamNames[0] ?? '',
        examNames: savedExamNames,
        pageCount: files.reduce((sum: number, f: any) => sum + (f.pageCount || 0), 0),
        allowDownload: !!productDetails.allowDownload,
        tagsString: productDetails.tags ? productDetails.tags.join(', ') : '',
        thumbnailUrl: productDetails.thumbnailUrl || null,
        thumbnailFileId: productDetails.thumbnailFileId ?? null,
        files: fileRows,
        sections: sectionRows,
        texts: textRows,
        itemOrder,
      });
      setIsFormInitialized(true);
    } else if (!isEditMode && !isFormInitialized) {
      setIsFormInitialized(true);
    }
  }, [isEditMode, productDetails, form.setValues, isFormInitialized]);

  // Applied in place rather than by remounting, so PDFs uploaded in the first
  // step survive an AI fill in the Details step.
  useEffect(() => {
    if (isEditMode || !aiInitialValues) return;
    const suggestedPrice = aiInitialValues.suggestedPrice ?? 0;
    form.setValues(prev => {
      const examNames = addSuggestedExam(prev.examNames ?? [], aiInitialValues.examName, officialExams);
      return {
        ...prev,
        title: aiInitialValues.title || prev.title,
        description: aiInitialValues.description || prev.description,
        shortDescription: aiInitialValues.shortDescription || prev.shortDescription,
        price: suggestedPrice > 0 ? suggestedPrice : prev.price,
        category: aiInitialValues.category || prev.category,
        languages: aiInitialValues.language ? itemLanguages({ language: aiInitialValues.language }) : prev.languages,
        examName: examNames[0] ?? prev.examName,
        examNames,
        tagsString: aiInitialValues.tags ? aiInitialValues.tags.join(', ') : prev.tagsString,
      };
    });
    // A suggested price means the product is not free; the choice must agree
    // with the price that will be saved.
    setIsFreeChecked(!(suggestedPrice > 0));
    if (suggestedPrice > 0) lastPriceRef.current = suggestedPrice;
    if (aiInitialValues.shortDescription || aiInitialValues.tags?.length) setMoreDetailsOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiInitialValues]);

  useEffect(() => {
    if (isFormInitialized && baselineRef.current === null) {
      baselineRef.current = snapshotValues(form.values, isFreeChecked);
    }
  }, [isFormInitialized, form.values, isFreeChecked]);

  // Files uploaded before page counting existed have no count; fill it in on load.
  const backfilledKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isFormInitialized) return;
    const filesNeedingCount = (form.values.files || []).filter(
      (f) => isRealFileUrl(f.fileUrl) && !f.pageCount && f.clientKey && !backfilledKeysRef.current.has(f.clientKey)
    );
    if (filesNeedingCount.length === 0) return;

    filesNeedingCount.forEach((f) => {
      const clientKey = f.clientKey;
      if (!clientKey) return;
      backfilledKeysRef.current.add(clientKey);
      postTeacherProductsPdfPageCount({ fileUrl: f.fileUrl })
        .then(({ pageCount }) => {
          if (!pageCount) return;
          handleFilesChange((prevFiles) =>
            prevFiles.map((pf) => (pf.clientKey === clientKey ? { ...pf, pageCount } : pf))
          );
        })
        .catch((err) => {
          if (err instanceof PdfRejectedError) {
            toast.error(`${f.title || 'A file'}: ${err.message}`);
            return;
          }
          console.error('Failed to backfill page count for', f.fileUrl, err);
        });
    });
  }, [isFormInitialized, form.values.files]);

  // Always pass an updater when the change comes from an async upload, so two
  // uploads finishing close together cannot overwrite each other's result.
  // Titles are only defaulted when a row is created, never re-derived here.
  const handleFilesChange = (update: FileRow[] | ((prevFiles: FileRow[]) => FileRow[])) => {
    form.setValues(prev => {
      const prevFiles = prev.files || [];
      const nextFiles = typeof update === 'function' ? update(prevFiles) : update;
      const total = nextFiles.reduce((acc, f) => acc + (f.pageCount || 0), 0);
      return { ...prev, files: nextFiles, pageCount: total };
    });
  };

  const startReplace = (clientKey: string) => {
    replaceKeyRef.current = clientKey;
    replaceInputRef.current?.click();
  };

  // Swaps the PDF on an existing row. The row keeps its id and title, so
  // students keep the same file entry, and the old object is not deleted:
  // nothing changes for students until the product is saved.
  const handleReplaceFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const clientKey = replaceKeyRef.current;
    replaceKeyRef.current = null;
    if (!file || !clientKey) return;
    const previous = (form.values.files || []).find((f) => f.clientKey === clientKey);
    setReplacing({ clientKey, progress: 0, checking: true });
    try {
      const checked = await checkStudyNotesPdf(file, pdfMaxMb);
      if ('error' in checked) {
        toast.error(checked.error);
        return;
      }
      const pdf = checked.file;
      setReplacing({ clientKey, progress: 0, checking: false });
      const result = await uploadFileToR2(
        pdf,
        'products/files',
        pdf.name,
        (progress) => setReplacing((prev) => ({ clientKey, progress, checking: false, status: prev?.status })),
        { onStatus: (status) => setReplacing((prev) => (prev ? { ...prev, status } : prev)) }
      );
      backfilledKeysRef.current.add(clientKey);
      handleFilesChange((prevFiles) =>
        prevFiles.map((f) =>
          f.clientKey === clientKey
            ? { ...f, fileUrl: result.url, fileId: result.key, fileSizeBytes: pdf.size, pageCount: null }
            : f
        )
      );
      try {
        const { pageCount } = await postTeacherProductsPdfPageCount({ fileUrl: result.url });
        handleFilesChange((prevFiles) =>
          prevFiles.map((f) => (f.clientKey === clientKey ? { ...f, pageCount } : f))
        );
      } catch (err) {
        if (err instanceof PdfRejectedError) {
          // The saved file stays on the row, so nothing changes for students.
          handleFilesChange((prevFiles) =>
            prevFiles.map((f) =>
              f.clientKey === clientKey && previous
                ? { ...f, fileUrl: previous.fileUrl, fileId: previous.fileId, fileSizeBytes: previous.fileSizeBytes, pageCount: previous.pageCount }
                : f
            )
          );
          toast.error(err.message);
          return;
        }
        console.error('Failed to read the page count of the replacement PDF', err);
      }
      toast.success(`Uploaded ${pdf.name}. Save to apply the replacement.`);
    } catch (err) {
      toast.error(parseErrorMessage(err) || 'Upload failed. Please try again.');
    } finally {
      setReplacing(null);
    }
  };

  const getRewriteContext = () => ({
    examName: form.values.examName || undefined,
    category: form.values.category || undefined,
    language: form.values.languages?.join(', ') || undefined,
    tags: form.values.tagsString ? form.values.tagsString.split(',').map(t => t.trim()).filter(Boolean) : undefined,
    fileTitles: form.values.files ? form.values.files.map(f => f.title).filter(Boolean) : undefined,
  });

  const handleAnalyzePdf = () => {
    if (!extractedPdfText) return;
    analyzePdfMutation.mutate(
      { title: form.values.title || undefined, extractedText: extractedPdfText },
      {
        onSuccess: (data) => {
          form.setValues(prev => {
            const examNames = addSuggestedExam(prev.examNames ?? [], data.examName, officialExams);
            return {
            ...prev,
            category: prev.category && prev.category.trim() !== '' ? prev.category : (data.category || prev.category),
            examName: examNames[0] ?? '',
            examNames,
            tagsString: prev.tagsString && prev.tagsString.trim() !== ''
              ? prev.tagsString
              : (data.tags && data.tags.length > 0 ? data.tags.join(', ') : prev.tagsString),
            };
          });
          toast.success("Applied suggestions from the PDF - review and adjust as needed.");
        },
      }
    );
  };

  // `required` blocks any save. The file requirement only blocks publishing,
  // so a draft can be saved before its PDF exists. Recommended items never block.
  const readiness = useMemo(() => {
    const required: string[] = [];
    const recommended: string[] = [];

    const titleLen = (form.values.title || '').trim().length;
    if (titleLen < 3) required.push("Add a title (at least 3 characters).");

    const descText = (form.values.description || '').replace(/<[^>]*>?/gm, '').trim();
    if (descText.length < 10) required.push("Add a full description (at least 10 characters).");

    if (form.values.price === undefined || form.values.price === null || Number.isNaN(form.values.price) || form.values.price < 0) {
      required.push("Set a price (0 for free).");
    }

    const realFiles = (form.values.files || []).filter(f => isRealFileUrl(f.fileUrl));
    const fileIssue = realFiles.length === 0 ? "Upload at least one PDF file before publishing." : null;
    // The server refuses to publish a note with no preview, so say it here,
    // before the teacher submits, instead of in an error after the save.
    const previewIssue =
      realFiles.length > 0 && lacksRequiredPreview(realFiles)
        ? 'Every note, free or paid, needs a preview of at least 1 page so students can see what is inside. Turn on "Enable free preview" on at least one PDF.'
        : null;

    const texts = form.values.texts || [];
    if (texts.length > 0 && realFiles.length === 0) {
      required.push("Upload at least one PDF before adding text notes.");
    }
    (form.values.sections || []).forEach((section, i) => {
      if (!section.title.trim()) required.push(`Name chapter ${i + 1}.`);
    });
    texts.forEach((text, i) => {
      const name = text.title.trim() || `Text ${i + 1}`;
      if (!text.title.trim()) required.push(`Give text ${i + 1} a title.`);
      if (!textHasContent(text.content)) required.push(`Write the text for "${name}", or remove it.`);
    });

    if (!form.values.shortDescription || form.values.shortDescription.trim().length === 0) {
      recommended.push("Add a short description - it's what students see on the card.");
    }
    if (!form.values.category) recommended.push("Pick a category so students can filter for it.");
    if (!form.values.languages?.length) recommended.push("Set the languages.");
    if (!form.values.examNames?.length) recommended.push("Tag the exams this is for, to help students find it.");
    if (!form.values.tagsString || form.values.tagsString.trim().length === 0) {
      recommended.push("Add a few tags to improve search visibility.");
    }

    return {
      required,
      recommended,
      fileIssue,
      previewIssue,
      isReadyToSave: required.length === 0,
      isReadyToPublish: required.length === 0 && !fileIssue,
    };
  }, [form.values]);

  // One click for the missing preview: the first PDF in the note gets a
  // preview of its first pages, which the teacher can change on that PDF.
  const turnOnDefaultPreview = () => {
    const inOrder = orderedItems(form.values)
      .filter((item): item is Extract<ChapterItem, { kind: 'pdf' }> => item.kind === 'pdf')
      .map((item) => item.file);
    const { changed } = withDefaultPreview(inOrder);
    if (!changed?.clientKey) return;
    handleFilesChange((prevFiles) => prevFiles.map((f) => (f.clientKey === changed.clientKey ? { ...f, previewEnabled: true, previewPages: changed.previewPages } : f)));
    setActiveStepTab('files');
    const pages = changed.previewPages ?? 1;
    toast.success(`Free preview on: students can read the first ${pages} ${pages === 1 ? 'page' : 'pages'} of "${changed.title.trim() || 'your first PDF'}". You can change this on the PDF.`);
  };

  const uploadedFiles = (form.values.files || []).filter((f) => isRealFileUrl(f.fileUrl));
  const previewedCount = uploadedFiles.filter((f) => f.previewEnabled).length;
  const previewSummary =
    uploadedFiles.length === 0
      ? 'No PDFs uploaded'
      : previewedCount === 0
        ? 'Off for every file'
        : `On for ${previewedCount} of ${uploadedFiles.length} ${uploadedFiles.length === 1 ? 'file' : 'files'}`;

  const discountPercent = isFreeChecked ? null : productDiscountPercent(form.values.price, form.values.discountPrice);
  const discountProblem =
    isFreeChecked || form.values.discountPrice == null
      ? null
      : !(form.values.price > 0)
        ? 'Enter the original price first.'
        : productDiscountError(form.values.price, form.values.discountPrice);

  const buildPayload = useCallback((rows: FileRow[] = form.values.files || []) => {
    const tags = form.values.tagsString
      ? form.values.tagsString.split(',').map(t => t.trim()).filter(Boolean)
      : [];
    // Chapters with nothing saved in them are left out, so the server drops
    // them. Files and texts share one position count, chapter by chapter.
    const items = orderedItems({ files: rows, texts: form.values.texts, itemOrder: form.values.itemOrder })
      .filter((item) => item.kind === 'text' || isRealFileUrl(item.file.fileUrl));
    const sections = (form.values.sections || []).filter((s) => items.some((item) => item.sectionKey === s.key));
    const position = new Map<string, number>();
    sections.forEach((s) => {
      items.filter((item) => item.sectionKey === s.key).forEach((item) => position.set(item.key, position.size));
    });

    // The server derives pdfUrl, size and page totals from this list, and
    // matches rows by id so saved files keep their ids.
    const files = rows
      .filter(f => isRealFileUrl(f.fileUrl))
      .map(f => ({
        id: f.id ?? null,
        title: f.title.trim(),
        fileUrl: f.fileUrl,
        fileId: f.fileId ?? null,
        fileSizeBytes: f.fileSizeBytes ?? null,
        pageCount: f.pageCount ?? null,
        previewEnabled: !!f.previewEnabled,
        previewPages: f.previewEnabled ? f.previewPages ?? null : null,
        sectionKey: f.sectionKey || null,
        orderIndex: f.clientKey ? position.get(f.clientKey) : undefined,
      }));

    return {
      title: form.values.title,
      description: form.values.description,
      shortDescription: form.values.shortDescription || null,
      price: isFreeChecked ? 0 : form.values.price,
      discountPrice: isFreeChecked ? null : form.values.discountPrice ?? null,
      category: form.values.category || null,
      languages: form.values.languages ?? [],
      examName: form.values.examNames?.[0] ?? null,
      examNames: form.values.examNames ?? [],
      tags,
      files,
      sections: sections.map((s) => ({ id: s.id ?? null, key: s.key, title: s.title.trim() })),
      texts: (form.values.texts || []).map((t) => ({
        id: t.id ?? null,
        sectionKey: t.sectionKey,
        title: t.title.trim(),
        content: t.content,
        isPreview: !!t.isPreview,
        orderIndex: position.get(t.key) ?? 0,
      })),
      pageCount: files.reduce((sum, f) => sum + (f.pageCount || 0), 0) || null,
      allowDownload: !!form.values.allowDownload,
      // Left out below the Individual plan, so a saved thumbnail stays as it is.
      ...(canAddThumbnail
        ? { thumbnailUrl: form.values.thumbnailUrl || null, thumbnailFileId: form.values.thumbnailUrl ? form.values.thumbnailFileId ?? null : null }
        : {}),
    };
  }, [form.values, isFreeChecked, canAddThumbnail]);

  const isDirty = baselineRef.current !== null && snapshotValues(form.values, isFreeChecked) !== baselineRef.current;
  const isSubmitting = createProductMutation.isPending || updateProductMutation.isPending || publishProductMutation.isPending || isSubmittingAction !== null;
  const guard = useUnsavedChangesGuard(
    (isDirty && !isSubmitting) || isUploadBusy,
    isUploadingNew
      ? 'A PDF is still uploading. If you leave now, it is lost.'
      : isEditMode
      ? 'Your changes on this page are not saved yet, including any PDFs you uploaded here. If you leave now, they are lost.'
      : 'This note is not saved yet, including any PDFs you uploaded. If you leave now, they are lost.'
  );

  const markSaved = () => {
    baselineRef.current = snapshotValues(form.values, isFreeChecked);
  };

  // Validation covers both tabs, so a failed save opens the tab holding the
  // first problem, says what it is and moves focus to it.
  const revealFirstError = () => {
    const result = formSchema.safeParse(form.values);
    const issue = result.success ? null : result.error.issues[0];
    if (!issue) {
      toast.error('Please fix the highlighted errors before saving.');
      return;
    }
    const [field, index] = issue.path;
    setActiveStepTab(FILES_TAB_FIELDS.has(String(field)) ? 'files' : 'details');
    if (MORE_DETAILS_FIELDS.has(String(field))) setMoreDetailsOpen(true);
    const text = field === 'texts' && typeof index === 'number' ? form.values.texts?.[index] : undefined;
    if (text) toggleTextOpen(text.key, true);
    const label = field === 'files' && typeof index === 'number'
      ? `File ${index + 1}`
      : field === 'sections' && typeof index === 'number'
        ? `Chapter ${index + 1}`
        : text
          ? `"${text.title.trim() || `Text ${(index as number) + 1}`}"`
          : FIELD_LABELS[String(field)] ?? 'Form';
    toast.error(`${label}: ${issue.message}`);
    setErrorFocusTick((n) => n + 1);
  };

  useEffect(() => {
    if (!errorFocusTick) return;
    const root = formRootRef.current;
    root?.querySelector<HTMLElement>('[id$="-form-item-message"]')?.scrollIntoView({ block: 'center' });
    root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus({ preventScroll: true });
  }, [errorFocusTick]);

  // The server only publishes PDFs it has opened, shown by a page count. The
  // count taken after upload or on load can fail quietly, so submitting
  // checks any file still without one and stops on the first that fails.
  const countUncheckedFiles = async (rows: FileRow[]): Promise<{ rows: FileRow[]; error: string | null }> => {
    const outcomes = await Promise.all(rows.map(async (f, index): Promise<{ row: FileRow; error?: string }> => {
      if (!isRealFileUrl(f.fileUrl) || f.pageCount) return { row: f };
      const label = `"${f.title.trim() || `File ${index + 1}`}"`;
      try {
        const { pageCount } = await postTeacherProductsPdfPageCount({ fileUrl: f.fileUrl });
        if (pageCount > 0) return { row: { ...f, pageCount } };
        return { row: f, error: `${label}: ${PDF_UNREADABLE_MESSAGE}` };
      } catch (err) {
        if (err instanceof PdfRejectedError) {
          return { row: f, error: `${label}: ${err.message} Use the replace button on this file, then submit again.` };
        }
        return {
          row: f,
          error: `${label} could not be checked (${parseErrorMessage(err) || 'network error'}). Nothing was saved or submitted. Try again, or replace this file if it keeps failing.`,
        };
      }
    }));
    const counts = new Map(outcomes.filter((o) => o.row.clientKey && o.row.pageCount).map((o) => [o.row.clientKey, o.row.pageCount]));
    if (counts.size > 0) {
      handleFilesChange((prevFiles) =>
        prevFiles.map((f) => (!f.pageCount && f.clientKey && counts.has(f.clientKey) ? { ...f, pageCount: counts.get(f.clientKey) } : f))
      );
    }
    return { rows: outcomes.map((o) => o.row), error: outcomes.find((o) => o.error)?.error ?? null };
  };

  const handleSave = async (action: 'save' | 'publish') => {
    if (!form.validateForm()) {
      revealFirstError();
      return;
    }
    const discountError = isFreeChecked ? null : productDiscountError(form.values.price, form.values.discountPrice);
    if (discountError) {
      setActiveStepTab('details');
      form.setFieldError('discountPrice', discountError);
      toast.error(`Discounted price: ${discountError}`);
      setErrorFocusTick((n) => n + 1);
      return;
    }
    if (action === 'publish' && !readiness.isReadyToPublish) {
      toast.error(readiness.fileIssue || "Please fix the highlighted issues before publishing.");
      return;
    }
    // Stop before saving rather than after: the save would go through and the
    // submit would fail with a message the teacher only sees for a moment.
    if (action === 'publish' && readiness.previewIssue && !isPublished && !isInReview && !adminEdit) {
      setActiveStepTab('files');
      toast.error(readiness.previewIssue);
      return;
    }
    setIsSubmittingAction(action);
    let rows = form.values.files || [];
    if (action === 'publish' && !isPublished && !isInReview && !adminEdit) {
      const checked = await countUncheckedFiles(rows);
      if (checked.error) {
        setIsSubmittingAction(null);
        setActiveStepTab('files');
        toast.error(checked.error);
        return;
      }
      rows = checked.rows;
    }
    const payload = buildPayload(rows);
    const leaveAfterSave = () => {
      markSaved();
      setIsSubmittingAction(null);
      navigate(exitTo);
    };
    // A plain save keeps the teacher in the editor, so uploading files and then
    // submitting does not mean reopening the note from the list.
    const stayAfterSave = () => {
      markSaved();
      setIsSubmittingAction(null);
    };

    if (isEditMode && productId) {
      updateProductMutation.mutate({ ...payload, id: productId }, {
        onSuccess: (saved) => {
          handleFilesChange((prevFiles) =>
            prevFiles.map((f) => {
              if (f.id || !isRealFileUrl(f.fileUrl)) return f;
              const match = saved.files.find((s) => s.fileUrl === f.fileUrl);
              return match ? { ...f, id: match.id } : f;
            })
          );
          // New chapters and texts take their ids, so the next save updates them in place.
          const sectionIds = new Map(payload.sections.map((s, i) => [s.key, saved.sections[i]?.id]));
          const textIdsByPosition = new Map(saved.texts.map((t) => [t.orderIndex, t.id]));
          const textPositions = new Map(payload.texts.map((t, i) => [form.values.texts?.[i]?.key, t.orderIndex]));
          form.setValues((prev) => ({
            ...prev,
            sections: (prev.sections || []).map((s) => ({ ...s, id: sectionIds.get(s.key) ?? s.id ?? null })),
            texts: (prev.texts || []).map((t) => {
              const at = textPositions.get(t.key);
              return { ...t, id: (at !== undefined ? textIdsByPosition.get(at) : undefined) ?? t.id ?? null };
            }),
          }));
          // A published product is already live and one in review is already
          // queued, so for those saving is the whole job.
          if (action === 'publish' && !isPublished && !isInReview && !adminEdit) {
            publishProductMutation.mutate({ id: productId }, {
              onSuccess: (result) => {
                toast.success(
                  result.published
                    ? `Saved. ${result.message}`
                    : 'Saved and submitted for review. We will email you once it is approved or needs changes.'
                );
                leaveAfterSave();
              },
              onError: (error) => {
                markSaved();
                setIsSubmittingAction(null);
                toast.error(`Your changes are saved, but the product was not ${publishesDirectly ? 'published' : 'submitted for review'}. ${parseErrorMessage(error)}`);
              },
            });
          } else {
            toast.success(
              isPublished ? 'Changes saved and live'
                : isInReview ? 'Changes saved. It is still in review.'
                : adminEdit ? 'Changes saved'
                : 'Draft saved'
            );
            if (adminEdit) leaveAfterSave();
            else stayAfterSave();
          }
        },
        onError: (error) => {
          setIsSubmittingAction(null);
          toast.error(parseErrorMessage(error) || 'The product could not be saved.');
        },
      });
    } else {
      // Creating sends the PDFs from the first step with the details and the
      // chosen visibility. Publishing then runs on the new draft.
      createProductMutation.mutate(visibility ? { ...payload, visibility } : payload, {
        onSuccess: (data) => {
          if (action === 'publish') {
            publishProductMutation.mutate({ id: data.id }, {
              onSuccess: (result) => {
                toast.success(
                  result.published
                    ? result.message
                    : 'Submitted for review. We will email you once it is approved or needs changes.'
                );
                leaveAfterSave();
              },
              onError: (error) => {
                markSaved();
                setIsSubmittingAction(null);
                toast.error(`Your note is saved as a draft, but it was not ${publishesDirectly ? 'published' : 'submitted for review'}. ${parseErrorMessage(error)}`);
                navigate(`/teacher/products/${data.id}/edit`);
              },
            });
            return;
          }
          markSaved();
          setIsSubmittingAction(null);
          toast.success('Draft saved.');
          navigate(`/teacher/products/${data.id}/edit`);
        },
        onError: (error) => {
          setIsSubmittingAction(null);
          toast.error(parseErrorMessage(error) || 'The product could not be created.');
        },
      });
    }
  };

  if (isEditMode && isDetailsLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.card}>
          <Skeleton className={styles.skeletonBar} />
          <Skeleton className={styles.skeletonBlock} />
          <Skeleton className={styles.skeletonBar} />
          <Skeleton className={styles.skeletonBar} />
        </div>
      </div>
    );
  }

  // Without the saved product there is nothing safe to edit: a blank form
  // could be saved over the real one.
  if (isEditMode && !productDetails) {
    return (
      <div className={styles.container}>
        <div className={styles.loadError} role="alert">
          <span className={styles.loadErrorIcon} aria-hidden="true">
            <AlertCircle size={26} />
          </span>
          <h2 className={styles.loadErrorTitle}>This product could not be loaded</h2>
          <p className={styles.loadErrorText}>
            {detailsError ? `${parseErrorMessage(detailsError).replace(/\.?$/, '.')}` : 'It did not come back from the server.'}{' '}
            Nothing has been changed. Try again, or go back to the list.
          </p>
          <div className={styles.loadErrorActions}>
            <Button onClick={() => refetchDetails()} disabled={isDetailsFetching}>
              {isDetailsFetching && <Spinner size="sm" />}
              Try again
            </Button>
            <Button variant="outline" onClick={() => navigate(exitTo)}>
              {adminEdit ? 'Go back' : <>Back to Notes &amp; PDFs</>}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const setFree = (checked: boolean) => {
    setIsFreeChecked(checked);
    if (checked) {
      // Remember whatever prices were there so switching back to paid
      // restores them instead of leaving 0 behind.
      if (form.values.price > 0) lastPriceRef.current = form.values.price;
      lastDiscountRef.current = form.values.discountPrice ?? null;
      form.setValues(prev => ({
        ...prev,
        price: 0,
        discountPrice: null,
      }));
    } else {
      form.setValues(prev => ({
        ...prev,
        price: lastPriceRef.current || prev.price || 0,
        discountPrice: lastDiscountRef.current,
      }));
    }
  };

  const sections = form.values.sections || [];
  const items = orderedItems(form.values);
  const hasRealPdf = (form.values.files || []).some((f) => isRealFileUrl(f.fileUrl));

  const addFileRow = (sectionKey: string) => {
    const clientKey = generateClientKey();
    form.setValues((prev) => ({
      ...prev,
      files: [
        ...(prev.files || []),
        { clientKey, id: null, title: `File ${(prev.files || []).length + 1}`, fileUrl: '', fileId: null, fileSizeBytes: null, pageCount: null, previewEnabled: false, previewPages: null, sectionKey },
      ],
      itemOrder: [...(prev.itemOrder || []), clientKey],
    }));
  };

  const addText = (sectionKey: string) => {
    const key = generateClientKey();
    form.setValues((prev) => ({
      ...prev,
      texts: [
        ...(prev.texts || []),
        { key, id: null, sectionKey, title: `Text ${(prev.texts || []).length + 1}`, content: '', isPreview: false },
      ],
      itemOrder: [...(prev.itemOrder || []), key],
    }));
    toggleTextOpen(key, true);
  };

  const updateText = (key: string, patch: Partial<TextRow>) =>
    form.setValues((prev) => ({ ...prev, texts: (prev.texts || []).map((t) => (t.key === key ? { ...t, ...patch } : t)) }));

  const removeText = (key: string) =>
    form.setValues((prev) => ({ ...prev, texts: (prev.texts || []).filter((t) => t.key !== key) }));

  const addChapter = () =>
    form.setValues((prev) => ({
      ...prev,
      sections: [...(prev.sections || []), { key: generateClientKey(), id: null, title: `Chapter ${(prev.sections || []).length + 1}` }],
    }));

  const updateChapter = (key: string, title: string) =>
    form.setValues((prev) => ({ ...prev, sections: (prev.sections || []).map((s) => (s.key === key ? { ...s, title } : s)) }));

  const moveChapter = (key: string, delta: -1 | 1) =>
    form.setValues((prev) => {
      const list = [...(prev.sections || [])];
      const from = list.findIndex((s) => s.key === key);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= list.length) return prev;
      [list[from], list[to]] = [list[to], list[from]];
      return { ...prev, sections: list };
    });

  const removeChapter = (key: string) =>
    form.setValues((prev) => ({ ...prev, sections: (prev.sections || []).filter((s) => s.key !== key) }));

  // Up and down move an item within its chapter; past the chapter's first or
  // last item it moves to the end of the chapter above or the start of the one below.
  const moveItem = (key: string, delta: -1 | 1) =>
    form.setValues((prev) => {
      const all = orderedItems(prev);
      const item = all.find((it) => it.key === key);
      if (!item) return prev;
      const order = all.map((it) => it.key);
      const siblings = all.filter((it) => it.sectionKey === item.sectionKey);
      const at = siblings.findIndex((it) => it.key === key);
      const neighbour = siblings[at + delta];
      if (neighbour) {
        const a = order.indexOf(key);
        const b = order.indexOf(neighbour.key);
        [order[a], order[b]] = [order[b], order[a]];
        return { ...prev, itemOrder: order };
      }
      const chapterList = prev.sections || [];
      const target = chapterList[chapterList.findIndex((s) => s.key === item.sectionKey) + delta];
      if (!target) return prev;
      const rest = order.filter((k) => k !== key);
      const targetKeys = all.filter((it) => it.sectionKey === target.key).map((it) => it.key);
      const insertAt = delta === 1 && targetKeys.length > 0 ? rest.indexOf(targetKeys[0]) : rest.length;
      rest.splice(insertAt, 0, key);
      return {
        ...prev,
        itemOrder: rest,
        files: item.kind === 'pdf'
          ? (prev.files || []).map((f) => (f.clientKey === key ? { ...f, sectionKey: target.key } : f))
          : prev.files,
        texts: item.kind === 'text'
          ? (prev.texts || []).map((t) => (t.key === key ? { ...t, sectionKey: target.key } : t))
          : prev.texts,
      };
    });

  // A move is possible unless the item is first or last in the whole note.
  const placeOf = (sectionKey: string, key: string) => {
    const firstChapter = sections[0]?.key;
    const lastChapter = sections[sections.length - 1]?.key;
    const siblings = items.filter((it) => it.sectionKey === sectionKey);
    const at = siblings.findIndex((it) => it.key === key);
    return {
      first: at === 0 && sectionKey === firstChapter,
      last: at === siblings.length - 1 && sectionKey === lastChapter,
    };
  };

  const renderTextEntry = (text: TextRow, index: number) => {
    const open = openTextKeys.has(text.key);
    const place = placeOf(text.sectionKey, text.key);
    const plain = text.content.replace(/<[^>]*>?/gm, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const words = plain ? plain.split(' ').length : 0;
    return (
      <div key={text.key} className={`${styles.fileEntry} ${styles.fileEntryCompact}`}>
        <div className={styles.fileRow}>
          <div className={styles.fileRowTop}>
            <div className={`${styles.fileRowIcon} ${styles.textRowIcon}`}>
              <AlignLeft size={16} />
            </div>
            <span className={styles.fileRowIndex}>Text</span>
            <span className={styles.fileRowMeta}>{words > 0 ? `${words} ${words === 1 ? 'word' : 'words'}` : 'Empty'}</span>
            <div className={styles.fileRowActions}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={open ? 'Close the editor' : 'Edit text'}
                aria-label={open ? 'Close the editor' : `Edit ${text.title || 'text'}`}
                aria-expanded={open}
                onClick={() => toggleTextOpen(text.key)}
              >
                {open ? <ChevronUp size={14} /> : <Pencil size={14} />}
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" title="Move up" aria-label="Move up" disabled={place.first} onClick={() => moveItem(text.key, -1)}>
                <ArrowUp size={14} />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" title="Move down" aria-label="Move down" disabled={place.last} onClick={() => moveItem(text.key, 1)}>
                <ArrowDown size={14} />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" title="Remove" aria-label="Remove text" onClick={() => removeText(text.key)}>
                <X size={14} />
              </Button>
            </div>
          </div>
          <FormItem name={`texts.${index}.title`} className={styles.fileRowInfo}>
            <FormLabel className={styles.fileRowNameLabel}>Title</FormLabel>
            <div className={styles.fileRowNameField}>
              <Pencil size={14} className={styles.fileRowNameIcon} aria-hidden="true" />
              <FormControl>
                <input
                  className={styles.fileRowNameInput}
                  aria-label="Text title"
                  value={text.title}
                  placeholder={`Text ${index + 1}`}
                  onChange={(e) => updateText(text.key, { title: e.target.value })}
                />
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
          <FormItem name={`texts.${index}.content`}>
            {open ? (
              <FormControl>
                <RichTextEditor
                  placeholder="Write the note here. Headings, lists, tables and images all work."
                  value={text.content}
                  onChange={(html) => updateText(text.key, { content: html })}
                />
              </FormControl>
            ) : plain ? (
              <p className={styles.textExcerpt}>{plain.length > 180 ? `${plain.slice(0, 180)}...` : plain}</p>
            ) : null}
            <FormMessage />
          </FormItem>
        </div>
        <div className={styles.filePreview}>
          <label className={styles.filePreviewToggle}>
            <Switch
              checked={!!text.isPreview}
              onCheckedChange={(on) => updateText(text.key, { isPreview: on })}
              aria-label={`Free preview for ${text.title || 'this text'}`}
            />
            <span>Free preview</span>
          </label>
          <span className={styles.filePreviewPagesOf}>
            {isFreeChecked
              ? text.isPreview ? 'Anyone can read this text before getting the note.' : 'Only students who get the note can read it.'
              : text.isPreview ? 'Anyone can read this text before buying.' : 'Only buyers can read it.'}
          </span>
        </div>
      </div>
    );
  };

  const renderChapters = (
    renderFileEntry: (file: FileRow, index: number, place: { first: boolean; last: boolean; number: number }) => React.ReactNode
  ) => (
    <div className={styles.chapterList}>
      {sections.map((section, sIndex) => {
        const chapterItems = items.filter((item) => item.sectionKey === section.key);
        const pdfCount = chapterItems.filter((item) => item.kind === 'pdf').length;
        const textCount = chapterItems.length - pdfCount;
        let pdfNumber = 0;
        return (
          <div key={section.key} className={styles.chapter}>
            <div className={styles.chapterHeader}>
              <span className={styles.chapterBadge} aria-hidden="true">{sIndex + 1}</span>
              <FormItem name={`sections.${sIndex}.title`} className={styles.chapterTitleItem}>
                <FormControl>
                  <input
                    className={styles.chapterTitleInput}
                    aria-label={`Name of chapter ${sIndex + 1}`}
                    value={section.title}
                    placeholder={`Chapter ${sIndex + 1}`}
                    onChange={(e) => updateChapter(section.key, e.target.value)}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
              <span className={styles.chapterCount}>
                {pdfCount} PDF{pdfCount === 1 ? '' : 's'}
                {textCount > 0 ? `, ${textCount} text${textCount === 1 ? '' : 's'}` : ''}
              </span>
              <div className={styles.fileRowActions}>
                <Button type="button" variant="ghost" size="icon-sm" title="Move chapter up" aria-label="Move chapter up" disabled={sIndex === 0} onClick={() => moveChapter(section.key, -1)}>
                  <ArrowUp size={14} />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" title="Move chapter down" aria-label="Move chapter down" disabled={sIndex === sections.length - 1} onClick={() => moveChapter(section.key, 1)}>
                  <ArrowDown size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  title={chapterItems.length > 0 ? 'Move or remove what is in this chapter first' : sections.length <= 1 ? 'A note needs at least one chapter' : 'Remove chapter'}
                  aria-label="Remove chapter"
                  disabled={chapterItems.length > 0 || sections.length <= 1}
                  onClick={() => removeChapter(section.key)}
                >
                  <X size={14} />
                </Button>
              </div>
            </div>

            {chapterItems.length === 0 ? (
              <div className={styles.filesEmptyState}>
                <FileText size={24} className={styles.filesEmptyStateIcon} />
                <p>{hasRealPdf ? 'This chapter is empty' : 'No PDFs yet'}</p>
                <span>
                  {hasRealPdf
                    ? 'Add a PDF or a text note. Empty chapters are not saved.'
                    : 'Upload the PDF students get when they buy this note. You can add more than one, and text notes once a PDF is in.'}
                </span>
              </div>
            ) : (
              <div className={styles.chapterItems}>
                {chapterItems.map((item) => {
                  if (item.kind === 'text') return renderTextEntry(item.text, item.index);
                  pdfNumber += 1;
                  return renderFileEntry(item.file, item.index, { ...placeOf(section.key, item.key), number: pdfNumber });
                })}
              </div>
            )}

            <div className={styles.chapterFooter}>
              <Button type="button" variant={chapterItems.length === 0 && !hasRealPdf ? 'primary' : 'outline'} size="sm" onClick={() => addFileRow(section.key)}>
                <Upload size={14} /> {pdfCount > 0 ? 'Add another PDF' : 'Upload a PDF'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasRealPdf}
                title={hasRealPdf ? undefined : 'Upload at least one PDF first'}
                onClick={() => addText(section.key)}
              >
                <AlignLeft size={14} /> Add text
              </Button>
              {!hasRealPdf && <span className={styles.chapterHint}>Text notes unlock once one PDF is uploaded.</span>}
            </div>
          </div>
        );
      })}
    </div>
  );

  const shortDescriptionItem = (
    <FormItem name="shortDescription">
      <div className={styles.labelRow}>
        <FormLabel>Short description</FormLabel>
        <AIRewriteButton
          field="shortDescription"
          contentType="product"
          currentValue={form.values.shortDescription || ''}
          context={{ ...getRewriteContext(), title: form.values.title, description: form.values.description }}
          onAccept={(suggestion) => form.setValues(prev => ({ ...prev, shortDescription: suggestion }))}
        />
      </div>
      <FormControl>
        <Input
          placeholder="One line for the card students see (max 255 characters)"
          value={form.values.shortDescription || ''}
          onChange={(e) => form.setValues(prev => ({ ...prev, shortDescription: e.target.value }))}
        />
      </FormControl>
      <FormMessage />
    </FormItem>
  );

  const tagsItem = (
    <FormItem name="tagsString">
      <FormLabel>Tags</FormLabel>
      <FormControl>
        <Input
          placeholder="e.g., physics, formulas, class 12 (comma separated)"
          value={form.values.tagsString || ''}
          onChange={(e) => form.setValues(prev => ({ ...prev, tagsString: e.target.value }))}
        />
      </FormControl>
      <FormMessage />
    </FormItem>
  );

  const showActions = () => {
    actionsRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    actionsRef.current?.querySelector<HTMLButtonElement>('button:last-of-type:not(:disabled)')?.focus({ preventScroll: true });
  };
  const goToStep = (step: 'details' | 'files') => {
    setActiveStepTab(step);
    formRootRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // Create only: the PDFs step hands over to Details once a PDF is in.
  const continueToDetails = () => {
    if (readiness.fileIssue) {
      toast.error('Upload at least one PDF first.');
      return;
    }
    goToStep('details');
  };

  const flowSteps: TeacherFlowStep[] = [
    {
      key: 'files', label: 'Content', hint: 'Chapters, PDFs and text',
      state: activeStepTab === 'files' ? 'current' : readiness.fileIssue ? 'todo' : 'done',
      onSelect: () => goToStep('files'),
    },
    {
      key: 'details', label: 'Details', hint: 'Title, exam and price',
      state: activeStepTab === 'details' ? 'current' : readiness.required.length === 0 ? 'done' : 'todo',
      onSelect: () => goToStep('details'),
    },
    {
      key: 'publish', label: 'Publish', hint: publishesDirectly ? 'Go live' : 'Send for review',
      state: isPublished || isInReview ? 'done' : 'todo',
      onSelect: showActions,
    },
  ];

  return (
    <div className={styles.container}>
      <Form {...form}>
        <form ref={formRootRef} onSubmit={(e) => e.preventDefault()} className={styles.pageLayout}>
          <div className={styles.mainColumn}>
            {guided && <TeacherFlowSteps label="Study note steps" steps={flowSteps} />}
            {isEditMode && !guided && (
              <div className={styles.stepTabs}>
                <button
                  type="button"
                  className={`${styles.stepTab} ${activeStepTab === 'details' ? styles.stepTabActive : ''}`}
                  onClick={() => setActiveStepTab('details')}
                >
                  1. Details
                </button>
                <button
                  type="button"
                  className={`${styles.stepTab} ${activeStepTab === 'files' ? styles.stepTabActive : ''}`}
                  onClick={() => setActiveStepTab('files')}
                >
                  2. Files
                </button>
              </div>
            )}

            {!isEditMode && activeStepTab === 'details' && detailsIntro}

            {activeStepTab === 'details' && (
            <div className={styles.section}>
              <FormItem name="title">
                <div className={styles.labelRow}>
                  <FormLabel>Title</FormLabel>
                  <AIRewriteButton
                    field="title"
                    contentType="product"
                    currentValue={form.values.title}
                    context={getRewriteContext()}
                    onAccept={(suggestion) => form.setValues(prev => ({ ...prev, title: suggestion }))}
                  />
                </div>
                <FormControl>
                  <Input
                    placeholder="e.g., Complete Physics Formula Sheet"
                    value={form.values.title}
                    onChange={(e) => form.setValues(prev => ({ ...prev, title: e.target.value }))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>

              {!guided && shortDescriptionItem}

              <FormItem name="description">
                <div className={styles.labelRow}>
                  <FormLabel>Description</FormLabel>
                  <AIRewriteButton
                    field="description"
                    contentType="product"
                    currentValue={form.values.description}
                    context={{ ...getRewriteContext(), title: form.values.title }}
                    onAccept={(suggestion) => form.setValues(prev => ({ ...prev, description: suggestion }))}
                  />
                </div>
                <FormControl>
                  <RichTextEditor
                    placeholder="Detailed description of what's included..."
                    value={form.values.description}
                    onChange={(html) => form.setValues(prev => ({ ...prev, description: html }))}
                    disableMediaUpload
                  />
                </FormControl>
                <FormMessage />
              </FormItem>

              <div className={styles.grid2}>
                <FormItem name="category">
                  <FormLabel>Category</FormLabel>
                  <FormControl>
                    <Select
                      value={form.values.category || undefined}
                      onValueChange={(val) => {
                        // Radix's Select fires a spurious onValueChange("") right after
                        // mount when the controlled value is set programmatically before
                        // the user has ever opened it (seen right after loading the saved
                        // category into the edit form). None of our category
                        // options are an empty string, so a real user selection can never
                        // produce "" — safe to ignore it here.
                        if (!val) return;
                        form.setValues(prev => ({ ...prev, category: val }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {DIGITAL_PRODUCT_CATEGORIES.map(cat => (
                          <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>

                <FormItem name="languages">
                  <FormLabel>Languages</FormLabel>
                  <FormControl>
                    <LanguageMultiPicker
                      value={form.values.languages ?? []}
                      onChange={(languages) => form.setValues(prev => ({ ...prev, languages }))}
                      placeholder="e.g., English, Hindi"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              </div>

              <FormItem name="examNames">
                <FormLabel>Exams</FormLabel>
                <FormControl>
                  <ExamMultiPicker
                    value={form.values.examNames ?? []}
                    onChange={(names) => form.setValues(p => ({ ...p, examNames: names, examName: names[0] ?? '' }))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>

              {canAddThumbnail && (
                <FormItem name="thumbnailUrl">
                  <FormLabel>Thumbnail (optional)</FormLabel>
                  <FormControl>
                    <ThumbnailUploader
                      value={form.values.thumbnailUrl}
                      currentFileId={form.values.thumbnailFileId ?? undefined}
                      folder="products/thumbnails"
                      onChange={(url, fileId) => form.setValues(prev => ({ ...prev, thumbnailUrl: url || null, thumbnailFileId: url ? fileId ?? null : null }))}
                      onRemove={() => form.setValues(prev => ({ ...prev, thumbnailUrl: null, thumbnailFileId: null }))}
                      onUploadingChange={setIsThumbnailUploading}
                    />
                  </FormControl>
                  <FormDescription>Shown on your note's card and page. Without one, students see the notes cover.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}

              {guided ? (
                <div className={styles.choiceGroup} role="radiogroup" aria-label="Pricing">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isFreeChecked}
                    className={styles.choice}
                    onClick={() => isFreeChecked && setFree(false)}
                  >
                    <span className={styles.choiceTitle}>Paid</span>
                    <span className={styles.choiceHint}>Students buy this note</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isFreeChecked}
                    className={styles.choice}
                    onClick={() => !isFreeChecked && setFree(true)}
                  >
                    <span className={styles.choiceTitle}>Free</span>
                    <span className={styles.choiceHint}>Students get it at no charge</span>
                  </button>
                </div>
              ) : (
              <FormItem name="isFree">
                <div className={styles.checkboxRow}>
                  <FormControl>
                    <Checkbox
                      checked={isFreeChecked}
                      onChange={(e) => setFree(e.target.checked)}
                    />
                  </FormControl>
                  <FormLabel>Keep this free for students</FormLabel>
                </div>
                <FormDescription>No charge - students can get it for free instead of adding it to cart.</FormDescription>
              </FormItem>
              )}

              {!(guided && isFreeChecked) && (
              <div className={styles.grid2}>
                <FormItem name="price">
                  <FormLabel>Original price</FormLabel>
                  <div className={styles.rupeeInput}>
                    <span className={styles.rupee} aria-hidden="true">₹</span>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        placeholder={isFreeChecked ? '0' : 'e.g., 999'}
                        value={form.values.price > 0 ? form.values.price : isFreeChecked ? 0 : ''}
                        // Editing happens through the checkbox above once it's
                        // free - disable direct entry so the two controls can't
                        // disagree (e.g. checkbox unchecked but price still 0).
                        disabled={isFreeChecked}
                        onChange={(e) => form.setValues(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                      />
                    </FormControl>
                  </div>
                  <FormDescription>The full price, shown struck through when there is a discount. {minPriceHint('studyNote')} Every note, free or paid, also needs a free preview of at least 1 page.</FormDescription>
                  <FormMessage />
                </FormItem>

                <FormItem name="discountPrice">
                  <FormLabel>Discounted price (optional)</FormLabel>
                  <div className={styles.discountRow}>
                    <div className={styles.rupeeInput}>
                      <span className={styles.rupee} aria-hidden="true">₹</span>
                      <FormControl>
                        <Input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          placeholder={isFreeChecked ? '' : 'e.g., 799'}
                          value={form.values.discountPrice ?? ''}
                          disabled={isFreeChecked}
                          onChange={(e) => {
                            const next = parseFloat(e.target.value);
                            form.setValues(prev => ({ ...prev, discountPrice: Number.isFinite(next) ? next : null }));
                          }}
                        />
                      </FormControl>
                    </div>
                    {discountPercent !== null && (
                      <span className={styles.discountPercent}>{discountPercent}% off</span>
                    )}
                  </div>
                  {discountProblem ? (
                    <p className={styles.discountProblem} role="alert">{discountProblem}</p>
                  ) : (
                    <>
                      <FormDescription>
                        Students pay this instead. Leave empty to sell at the original price.
                      </FormDescription>
                      <FormMessage />
                    </>
                  )}
                </FormItem>
              </div>
              )}

              {!isFreeChecked && !(guided && isFreeChecked) && (
                <EarningsEstimate ordinaryEducation price={form.values.price} discountPrice={form.values.discountPrice} unit="sale" />
              )}

              {guided ? (
                <Collapsible open={moreDetailsOpen} onOpenChange={setMoreDetailsOpen} className={styles.moreDetails}>
                  <CollapsibleTrigger className={styles.moreDetailsTrigger}>
                    More details
                    <span className={styles.moreDetailsHint}>Short description and tags. Optional.</span>
                    <ChevronDown size={16} aria-hidden="true" className={styles.moreDetailsChevron} />
                  </CollapsibleTrigger>
                  <CollapsibleContent className={styles.moreDetailsContent}>
                    {shortDescriptionItem}
                    {tagsItem}
                  </CollapsibleContent>
                </Collapsible>
              ) : (
                <div>{tagsItem}</div>
              )}
            </div>
            )}

            {/* Files are the first step, for a new note and an existing one. */}
            {activeStepTab === 'files' && (
            <div className={styles.section}>
              <div className={styles.fileList}>
                <div className={styles.fileListHeader}>
                  <span className={styles.fileListLabel}>Chapters</span>
                  <div className={styles.fileListHeaderActions}>
                    {extractedPdfText && !adminEdit && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAnalyzePdf}
                        disabled={analyzePdfMutation.isPending}
                      >
                        {analyzePdfMutation.isPending ? <Spinner size="sm" /> : <Sparkles size={14} />}
                        Suggest details from PDF
                      </Button>
                    )}
                    <Button type="button" variant="outline" size="sm" onClick={addChapter}>
                      <FolderPlus size={16} /> Add chapter
                    </Button>
                  </div>
                </div>
                <p className={styles.chapterIntro}>
                  Split your note into chapters, like a course. Each chapter holds PDFs and text notes. Students see them as collapsible sections.
                </p>
                {readiness.previewIssue && !isPublished && !isInReview && !adminEdit && (
                  <div className={`${styles.issueBox} ${styles.requiredBox}`} role="status">
                    <ul>
                      <li><AlertTriangle size={13} /> {readiness.previewIssue}</li>
                    </ul>
                    <Button type="button" variant="outline" size="sm" onClick={turnOnDefaultPreview}>
                      Turn on a free preview
                    </Button>
                  </div>
                )}

                {(() => {
                  const renderFileEntry = (file: FileRow, index: number, place: { first: boolean; last: boolean; number: number }) => {
                    const allFiles = form.values.files || [];
                    const uploaded = isRealFileUrl(file.fileUrl);
                    const uploadedCount = allFiles.filter((f) => isRealFileUrl(f.fileUrl)).length;
                    const clientKey = file.clientKey;
                    const isReplacing = !!clientKey && replacing?.clientKey === clientKey;
                    const setTitle = (title: string) =>
                      handleFilesChange(prevFiles => prevFiles.map(f => (f.clientKey === clientKey ? { ...f, title } : f)));
                    const removeRow = () =>
                      handleFilesChange(prevFiles => prevFiles.filter(f => f.clientKey !== clientKey));
                    const moveRow = (delta: -1 | 1) => clientKey && moveItem(clientKey, delta);
                    const setPreviewEnabled = (on: boolean) =>
                      handleFilesChange(prevFiles => prevFiles.map(f => {
                        if (f.clientKey !== clientKey) return f;
                        if (!on) return { ...f, previewEnabled: false };
                        return { ...f, previewEnabled: true, previewPages: f.previewPages ?? defaultPreviewPages(f.pageCount) };
                      }));
                    const setPreviewPages = (pages: number | null) =>
                      handleFilesChange(prevFiles => prevFiles.map(f => (f.clientKey === clientKey ? { ...f, previewPages: pages } : f)));
                    const previewProblem = file.previewEnabled
                      ? filePreviewError(file.title, true, file.previewPages, file.pageCount)
                      : null;
                    const meta = [
                      file.pageCount ? `${file.pageCount} pages` : '',
                      file.fileSizeBytes ? `${(file.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB` : '',
                    ].filter(Boolean).join(' · ');

                    return (
                      <div
                        key={clientKey ?? `row-${index}`}
                        className={`${styles.fileEntry} ${uploaded ? styles.fileEntryCompact : ''}`}
                      >
                        {uploaded ? (
                          <>
                          <div className={styles.fileRow}>
                            <div className={styles.fileRowTop}>
                              <div className={styles.fileRowIcon}>
                                <FileText size={16} />
                              </div>
                              <span className={styles.fileRowIndex}>PDF {place.number}</span>
                              <div className={styles.fileRowActions}>
                                <Button type="button" variant="ghost" size="icon-sm" title="Preview PDF" aria-label="Preview PDF" onClick={() => { setPreviewPdfTitle(file.title || `File ${index + 1}`); setPreviewPdfUrl(file.fileUrl); }}>
                                  <Eye size={14} />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  title="Replace PDF"
                                  aria-label={`Replace the PDF for ${file.title || `file ${index + 1}`}`}
                                  disabled={replacing !== null || isSubmitting}
                                  onClick={() => clientKey && startReplace(clientKey)}
                                >
                                  {isReplacing ? <Spinner size="sm" /> : <RefreshCw size={14} />}
                                </Button>
                                <Button type="button" variant="ghost" size="icon-sm" title="Move up" aria-label="Move up" disabled={place.first} onClick={() => moveRow(-1)}>
                                  <ArrowUp size={14} />
                                </Button>
                                <Button type="button" variant="ghost" size="icon-sm" title="Move down" aria-label="Move down" disabled={place.last} onClick={() => moveRow(1)}>
                                  <ArrowDown size={14} />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  title={uploadedCount <= 1 ? 'A product needs at least one PDF. Use Replace instead.' : 'Remove'}
                                  aria-label="Remove file"
                                  disabled={uploadedCount <= 1 || isReplacing}
                                  onClick={removeRow}
                                >
                                  <X size={14} />
                                </Button>
                              </div>
                            </div>
                            <FormItem name={`files.${index}.title`} className={styles.fileRowInfo}>
                              <FormLabel className={styles.fileRowNameLabel}>File name</FormLabel>
                              <div className={styles.fileRowNameField}>
                                <Pencil size={14} className={styles.fileRowNameIcon} aria-hidden="true" />
                                <FormControl>
                                  <input
                                    className={styles.fileRowNameInput}
                                    aria-label={`File name, PDF ${place.number}`}
                                    value={file.title || ''}
                                    placeholder={`File ${index + 1}`}
                                    onChange={(e) => setTitle(e.target.value)}
                                  />
                                </FormControl>
                              </div>
                              <span className={styles.fileRowMeta}>
                                {isReplacing
                                  ? replacing?.checking
                                    ? 'Checking PDF...'
                                    : replacing?.status === 'offline'
                                      ? `Waiting for internet... ${replacing.progress}%`
                                      : replacing?.status === 'reconnecting'
                                        ? `Connection lost, retrying... ${replacing.progress}%`
                                        : `Uploading replacement... ${replacing?.progress ?? 0}%`
                                  : meta}
                              </span>
                              <FormMessage />
                            </FormItem>
                          </div>
                          <div className={styles.filePreview}>
                            <label className={styles.filePreviewToggle}>
                              <Switch
                                checked={!!file.previewEnabled}
                                onCheckedChange={setPreviewEnabled}
                                aria-label={`Enable free preview for ${file.title || `file ${index + 1}`}`}
                              />
                              <span>Enable free preview</span>
                            </label>
                            {file.previewEnabled && (
                              <FormItem name={`files.${index}.previewPages`} className={styles.filePreviewPages}>
                                <div className={styles.filePreviewPagesRow}>
                                  <FormLabel className={styles.filePreviewPagesLabel}>Preview pages</FormLabel>
                                  <FormControl>
                                    <Input
                                      type="number"
                                      inputMode="numeric"
                                      min={1}
                                      max={file.pageCount || undefined}
                                      className={styles.filePreviewPagesInput}
                                      value={file.previewPages ?? ''}
                                      onChange={(e) => {
                                        const next = parseInt(e.target.value, 10);
                                        setPreviewPages(Number.isFinite(next) ? next : null);
                                      }}
                                    />
                                  </FormControl>
                                  <span className={styles.filePreviewPagesOf}>
                                    {file.pageCount ? `of ${file.pageCount}` : 'Page count pending'}
                                  </span>
                                </div>
                                {previewProblem ? (
                                  <p className={styles.filePreviewProblem} role="alert">{previewProblem}</p>
                                ) : (
                                  <FormMessage />
                                )}
                              </FormItem>
                            )}
                          </div>
                          </>
                        ) : (
                          <div className={styles.fileEntryEmpty}>
                            <div className={styles.fileEntryEmptyHeader}>
                              <input
                                className={styles.fileTitleInput}
                                aria-label={`Title of file ${index + 1}`}
                                value={file.title || ''}
                                placeholder={`File ${index + 1}`}
                                onChange={(e) => setTitle(e.target.value)}
                              />
                              <Button type="button" variant="ghost" size="icon-sm" title="Remove" aria-label="Remove file" onClick={removeRow}>
                                <X size={14} />
                              </Button>
                            </div>
                            <FileUploader
                              className={styles.compactUploader}
                              folder="products/files"
                              acceptedTypes="application/pdf"
                              maxSizeInMB={pdfMaxMb}
                              label={`Upload PDF (up to ${pdfMaxMb} MB, no password)`}
                              validateFile={(picked) => checkStudyNotesPdf(picked, pdfMaxMb)}
                              onError={(error) => toast.error(error.message)}
                              onUploadingChange={(busy) => {
                                if (clientKey) setRowUploading(clientKey, busy);
                              }}
                              onSuccess={async (res) => {
                                if (!res.url) return;
                                handleFilesChange(prevFiles => prevFiles.map(f =>
                                  f.clientKey === clientKey
                                    ? { ...f, fileUrl: res.url, fileId: res.fileId, fileSizeBytes: res.size }
                                    : f
                                ));
                                // Stops the load-time backfill from counting this file a second time.
                                if (clientKey) backfilledKeysRef.current.add(clientKey);
                                try {
                                  // Counted on the server: the CDN sends no CORS headers, so the browser cannot read the PDF.
                                  const { pageCount, textPreview } = await postTeacherProductsPdfPageCount({ fileUrl: res.url });
                                  handleFilesChange(prevFiles => prevFiles.map(f =>
                                    f.clientKey === clientKey ? { ...f, pageCount } : f
                                  ));
                                  // The first file's text is enough context for "Suggest details from PDF".
                                  if (index === 0 && textPreview) {
                                    setExtractedPdfText(textPreview);
                                  }
                                } catch (err) {
                                  if (err instanceof PdfRejectedError) {
                                    handleFilesChange(prevFiles => prevFiles.map(f =>
                                      f.clientKey === clientKey
                                        ? { ...f, fileUrl: '', fileId: null, fileSizeBytes: null, pageCount: null }
                                        : f
                                    ));
                                    toast.error(err.message);
                                    return;
                                  }
                                  console.error("Failed to auto-detect PDF page count:", err);
                                }
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  };
                  return renderChapters(renderFileEntry);
                })()}
                {form.errors.files && typeof form.errors.files === 'string' && (
                  <p className={styles.errorMessage}>{form.errors.files}</p>
                )}
              </div>

              <div className={styles.grid2}>
                <FormItem name="pageCount">
                  <FormLabel>Total Pages</FormLabel>
                  <div className={styles.pageCountDisplay}>
                    {form.values.pageCount
                      ? `${form.values.pageCount} pages`
                      : (form.values.files || []).some(f => isRealFileUrl(f.fileUrl))
                        ? 'Page count unavailable'
                        : 'No PDFs uploaded'}
                  </div>
                  <FormDescription>Auto-calculated from uploaded PDFs.</FormDescription>
                  <FormMessage />
                </FormItem>

                <div className={styles.previewSummary}>
                  <span className={styles.previewSummaryLabel}>Free preview</span>
                  <div className={styles.pageCountDisplay}>
                    {previewSummary}
                  </div>
                  <p className={styles.previewSummaryHint}>
                    Set it on each PDF above, at least 1 page on one PDF. Students see only those pages, and only for files with the preview on.
                  </p>
                </div>
              </div>

              <FormItem name="allowDownload" className={styles.downloadToggle}>
                <div className={styles.downloadToggleRow}>
                  <FormLabel>Allow students to download this note</FormLabel>
                  <FormControl>
                    <Switch
                      className={styles.downloadSwitch}
                      checked={!!form.values.allowDownload}
                      onCheckedChange={(checked) => form.setValues(prev => ({ ...prev, allowDownload: checked }))}
                    />
                  </FormControl>
                </div>
                <FormDescription>
                  On by default. When on, students who bought this note can download every PDF in it from their dashboard. Turn it off to let them read it in the reader only.
                </FormDescription>
              </FormItem>
            </div>
            )}
          </div>

          <aside className={styles.sidebar}>
            <div className={styles.readinessCard}>
              <h3 className={styles.readinessTitle}>
                {readiness.isReadyToSave ? (
                  <><CheckCircle size={18} className={styles.successIcon} /> Ready to save</>
                ) : (
                  <><AlertTriangle size={18} className={styles.warningIcon} /> Not ready yet</>
                )}
              </h3>

              {readiness.required.length > 0 && (
                <div className={`${styles.issueBox} ${styles.requiredBox}`}>
                  <h4>Required</h4>
                  <ul>
                    {readiness.required.map((issue, idx) => (
                      <li key={idx}><AlertTriangle size={13} /> {issue}</li>
                    ))}
                  </ul>
                </div>
              )}

              {readiness.fileIssue && (
                <div className={`${styles.issueBox} ${styles.requiredBox}`}>
                  <h4>{isPublished ? 'Missing on the live product' : 'Required to publish'}</h4>
                  <ul>
                    <li><AlertTriangle size={13} /> {readiness.fileIssue}</li>
                  </ul>
                </div>
              )}

              {readiness.previewIssue && !isPublished && !isInReview && !adminEdit && (
                <div className={`${styles.issueBox} ${styles.requiredBox}`}>
                  <h4>{publishesDirectly ? 'Required to publish' : 'Required to submit for review'}</h4>
                  <ul>
                    <li><AlertTriangle size={13} /> {readiness.previewIssue}</li>
                  </ul>
                  <Button type="button" variant="outline" size="sm" onClick={turnOnDefaultPreview}>
                    Turn on a free preview
                  </Button>
                </div>
              )}

              {readiness.recommended.length > 0 && (
                <div className={`${styles.issueBox} ${styles.recommendedBox}`}>
                  <h4>Recommended</h4>
                  <ul>
                    {readiness.recommended.map((issue, idx) => (
                      <li key={idx}><AlertTriangle size={13} /> {issue}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {isEditMode && <ContentVisibilityPanel contentType="digital_product" contentId={productId} />}
            {isEditMode && <AccessPlansPanel contentType="digital_product" contentId={productId} />}

            <div className={styles.actionsCard} ref={actionsRef}>
              {!isPublished && !isInReview && !adminEdit && <PublishCapNotice cap={publishCap} />}
              {isPublished && (
                <p className={styles.liveNote}>This product is live. Saving updates it for students straight away.</p>
              )}
              {isInReview && (
                <>
                  <p className={styles.liveNote}>This product is in review. Students can buy it once our team approves it.</p>
                  <WithdrawReviewButton
                    contentType="digital_product"
                    contentId={productId!}
                    title={productDetails?.title || 'This study note'}
                    onWithdrawn={() => refetchDetails()}
                  />
                </>
              )}
              {isUploadingNew && (
                <p className={styles.liveNote} role="status">
                  Saving waits until your PDF finishes uploading.
                </p>
              )}
              {isThumbnailUploading && !isUploadingNew && (
                <p className={styles.liveNote} role="status">
                  Saving waits until your thumbnail finishes uploading.
                </p>
              )}
              <Button type="button" variant="outline" onClick={() => guard.leave(exitTo)} disabled={isSubmitting}>
                Cancel
              </Button>
              {!isEditMode && activeStepTab === 'files' ? (
                <Button
                  type="button"
                  onClick={continueToDetails}
                  disabled={isSubmitting || replacing !== null || isUploadBusy}
                >
                  Next: Add details
                </Button>
              ) : isPublished || isInReview || adminEdit ? (
                <Button
                  type="button"
                  onClick={() => handleSave('save')}
                  disabled={!readiness.isReadyToSave || isSubmitting || replacing !== null || isUploadBusy}
                >
                  {isSubmittingAction === 'save' && <Spinner size="sm" />}
                  Save changes
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleSave('save')}
                    disabled={!readiness.isReadyToSave || isSubmitting || replacing !== null || isUploadBusy}
                  >
                    {isSubmittingAction === 'save' && <Spinner size="sm" />}
                    {productDetails?.status === 'archived' ? 'Save changes' : 'Save as Draft'}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleSave('publish')}
                    disabled={
                      !readiness.isReadyToPublish || isSubmitting || replacing !== null || isUploadBusy || publishCap.reached
                    }
                    title={readiness.fileIssue || undefined}
                  >
                    {isSubmittingAction === 'publish' && <Spinner size="sm" />}
                    {publishesDirectly ? <>Save &amp; publish</> : <>Save &amp; submit for review</>}
                  </Button>
                </>
              )}
            </div>
          </aside>
        </form>
      </Form>

      <input
        ref={replaceInputRef}
        type="file"
        accept="application/pdf"
        hidden
        onChange={handleReplaceFile}
      />
      {guard.dialog}

      {previewPdfUrl && (
        <React.Suspense fallback={<div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', zIndex: 9999 }}><Spinner /></div>}>
          <LazyPdfReaderDialog isOpen onClose={() => setPreviewPdfUrl(null)} title={previewPdfTitle} source={{ kind: 'pdf', url: previewPdfUrl }} />
        </React.Suspense>
      )}
    </div>
  );
};
