import React, { useState, useEffect } from "react";
import { Helmet } from "react-helmet";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAdminStudentBankDetailsList, useVerifyStudentBankDetails } from "../helpers/useAdminStudentBankDetails";
import { useListUrlParams } from "../helpers/useListUrlParams";
import { useRefetchOnLinkArrival } from "../helpers/useRefetchOnLinkArrival";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { Skeleton } from "../components/Skeleton";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { ConsoleListToolbar } from "../components/ConsoleListToolbar";
import { ConsoleListEmpty } from "../components/ConsoleListEmpty";
import { ConsoleListPagination } from "../components/ConsoleListPagination";
import {
  Dialog,
  DialogClose,
} from "../components/Dialog";
import {
  ConsoleDialogContent,
  ConsoleDialogHeader,
  ConsoleDialogBody,
  ConsoleDialogFooter,
} from "../components/ConsoleDialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/Tooltip";
import { Landmark, XCircle, BadgeCheck, AlertCircle, Eye } from "lucide-react";
import { toast } from "sonner";
import { StudentBankDetailsAdminView, BankDetailsVerificationStatusFilterArray, StudentBankDetailsSortColumn } from "../endpoints/admin/student-bank-details/list_GET.schema";
import { SortableTh } from "../components/SortableTh";
import type { SortOrder } from "../helpers/useTableSort";
import { BankVerificationStatus } from "../helpers/schema";
import styles from "./admin.students.bank-details.module.css";

const sentenceCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const STATUS_TABS = BankDetailsVerificationStatusFilterArray.map((status) => ({
  value: status,
  label: status === "all" ? "All" : sentenceCase(status),
}));

/* Shared by the loading and loaded tables so the columns do not jump. */
const TableColumns = () => (
  <colgroup>
    <col />
    <col className={styles.colAccount} />
    <col className={styles.colTax} />
    <col className={styles.colPanCard} />
    <col className={styles.colStatus} />
    <col className={styles.colDate} />
    <col className={styles.colActions} />
  </colgroup>
);

const StackSkeleton = ({ top, bottom }: { top: string; bottom: string }) => (
  <div className={styles.stack}>
    <Skeleton style={{ height: "0.875rem", width: top }} />
    <Skeleton style={{ height: "0.75rem", width: bottom }} />
  </div>
);

const DetailRowSkeleton = () => (
  <tr>
    <td><StackSkeleton top="60%" bottom="80%" /></td>
    <td><StackSkeleton top="70%" bottom="85%" /></td>
    <td><StackSkeleton top="75%" bottom="60%" /></td>
    <td><Skeleton style={{ height: "1.75rem", width: "2.75rem" }} /></td>
    <td><Skeleton style={{ height: "1.125rem", width: "4rem" }} /></td>
    <td><Skeleton style={{ height: "0.875rem", width: "5rem" }} /></td>
    <td><Skeleton style={{ height: "1.5rem", width: "5.5rem", marginLeft: "auto" }} /></td>
  </tr>
);

const DetailCardSkeleton = () => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.stack}>
        <Skeleton style={{ height: "1rem", width: "9rem", maxWidth: "100%" }} />
        <Skeleton style={{ height: "0.75rem", width: "12rem", maxWidth: "100%" }} />
      </div>
      <Skeleton style={{ height: "2rem", width: "6rem", flexShrink: 0 }} />
    </div>
    <div className={styles.cardStats}>
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} style={{ height: "2rem", width: "100%" }} />
      ))}
    </div>
  </div>
);

const rejectFormSchema = z.object({
  rejectionReason: z.string().min(10, "Give a reason of at least 10 characters so the student knows what to fix."),
});
type RejectFormValues = z.infer<typeof rejectFormSchema>;

const AdminStudentBankDetailsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const { read, write } = useListUrlParams();
  const statusFilter = read("status", BankDetailsVerificationStatusFilterArray, "all");
  const [selectedDetail, setSelectedDetail] = useState<StudentBankDetailsAdminView | null>(null);
  const [dialogState, setDialogState] = useState<'view' | 'verify' | 'reject' | null>(null);
  const [eligibility, setEligibility] = useState<""|"unreviewed"|"adult_verified"|"minor_guardian_unverified"|"minor_guardian_reviewed">("");
  const [sortBy, setSortBy] = useState<StudentBankDetailsSortColumn | null>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");


  const { data, isFetching, isError, error, refetch } = useAdminStudentBankDetailsList({
    page,
    search: searchTerm,
    status: statusFilter,
    ...(sortBy ? { sortBy, sortOrder } : {}),
  });
  useRefetchOnLinkArrival(statusFilter !== "all", isFetching, refetch);

  /* Text starts A to Z; the submitted date starts with the newest. */
  const toggleSort = (column: StudentBankDetailsSortColumn) => {
    setPage(1);
    if (column === sortBy) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(column);
    setSortOrder(column === "submitted" ? "desc" : "asc");
  };
  const sort = { sortBy, sortOrder, toggleSort };

  const verifyMutation = useVerifyStudentBankDetails();

  const { register, handleSubmit, formState: { errors }, reset } = useForm<RejectFormValues>({
    resolver: zodResolver(rejectFormSchema),
  });

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter]);

  const openDialog = (state: 'view' | 'verify' | 'reject', detail: StudentBankDetailsAdminView) => {
    setSelectedDetail(detail);
    setDialogState(state);
    setEligibility("");
    if (state === 'reject') {
      reset({ rejectionReason: '' });
    }
  };

  const closeDialog = () => {
    setSelectedDetail(null);
    setDialogState(null);
  };

  const handleVerify = () => {
    if (!selectedDetail || !eligibility) return;
    verifyMutation.mutate(
      { bankDetailsId: selectedDetail.id, action: 'verify', payoutEligibility: eligibility },
      {
        onSuccess: () => {
          toast.success("Manual review saved.");
          closeDialog();
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Could not verify these details.");
        },
      }
    );
  };

  const handleReject = (values: RejectFormValues) => {
    if (!selectedDetail) return;
    verifyMutation.mutate(
      { bankDetailsId: selectedDetail.id, action: 'reject', rejectionReason: values.rejectionReason },
      {
        onSuccess: () => {
          toast.success("Bank details rejected. The student has been notified.");
          closeDialog();
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : "Could not reject these details.");
        },
      }
    );
  };

  const formatDate = (date: Date | string | null): string => {
    if (!date) return "Not recorded";
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short', day: '2-digit', year: 'numeric',
    });
  };

  const maskAccountNumber = (accountNumber: string | null) => accountNumber ? `****${accountNumber.slice(-4)}` : "—";

  const getStatusBadgeVariant = (status: BankVerificationStatus) => {
    switch (status) {
      case 'verified': return 'success';
      case 'rejected': return 'destructive';
      case 'pending': return 'warning';
      default: return 'default';
    }
  };

  const isFiltered = searchTerm !== "" || statusFilter !== "all";

  const clearFilters = () => {
    setSearchTerm("");
    write({ status: null });
  };

  const handleStatusChange = (value: string) => {
    setPage(1);
    write({ status: value === "all" ? null : value });
  };

  const renderStatusFlag = (detail: StudentBankDetailsAdminView) => (
    <div className={styles.stack}><Badge variant={getStatusBadgeVariant(detail.verificationStatus)} className={styles.flag}>
      {sentenceCase(detail.verificationStatus)}
    </Badge><small>{detail.payoutEligibility === "adult_verified" ? "Adult verified" : detail.payoutEligibility === "minor_guardian_reviewed" ? "Guardian reviewed · payout held" : detail.payoutEligibility === "minor_guardian_unverified" ? "Guardian not verified · payout held" : "Eligibility not reviewed"}</small></div>
  );

  const renderPanThumb = (detail: StudentBankDetailsAdminView) =>
    detail.panCardImageBase64 ? (
      <button
        type="button"
        className={styles.panThumbButton}
        onClick={() => openDialog('view', detail)}
        aria-label={`View PAN card for ${detail.studentName}`}
      >
        <img src={detail.panCardImageBase64} alt="" className={styles.panThumbnail} />
      </button>
    ) : (
      <span className={styles.emptyLine}>Not given</span>
    );

  const renderActions = (detail: StudentBankDetailsAdminView) => (
    <div className={styles.rowActions}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-md"
            className={styles.iconButton}
            aria-label={`View bank details for ${detail.studentName}`}
            onClick={() => openDialog('view', detail)}
          >
            <Eye />
          </Button>
        </TooltipTrigger>
        <TooltipContent>View details</TooltipContent>
      </Tooltip>
      {(
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-md"
              className={styles.iconButton}
              aria-label={`Verify bank details for ${detail.studentName}`}
              onClick={() => openDialog('verify', detail)}
            >
              <BadgeCheck />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Verify</TooltipContent>
        </Tooltip>
      )}
      {(detail.verificationStatus === 'pending' || detail.verificationStatus === 'verified') && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-md"
              className={`${styles.iconButton} ${styles.iconButtonDanger}`}
              aria-label={`Reject bank details for ${detail.studentName}`}
              onClick={() => openDialog('reject', detail)}
            >
              <XCircle />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Reject</TooltipContent>
        </Tooltip>
      )}
    </div>
  );

  const renderContent = () => {
    if (isFetching) {
      return (
        <>
          <div className={styles.tableContainer}>
            <table className={styles.table}>
              <TableColumns />
              <tbody>
                {Array.from({ length: 10 }).map((_, i) => <DetailRowSkeleton key={i} />)}
              </tbody>
            </table>
          </div>
          <div className={styles.cardsContainer}>
            {Array.from({ length: 4 }).map((_, i) => <DetailCardSkeleton key={i} />)}
          </div>
        </>
      );
    }

    if (isError) {
      return (
        <ConsoleListEmpty
          tone="error"
          icon={<AlertCircle size={24} />}
          title="Could not load the bank details"
          description={error instanceof Error ? error.message : "The request did not come back. Check your connection and try again."}
        >
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </ConsoleListEmpty>
      );
    }

    if (!data || data.bankDetails.length === 0) {
      return (
        <ConsoleListEmpty
          icon={<Landmark size={24} />}
          title={isFiltered ? "No bank details match these filters" : "No bank details submitted yet"}
          description={
            isFiltered
              ? "Nothing here for this status and search. Widen the filters to see the rest."
              : "Students who add payout details for prize money appear here."
          }
        >
          {isFiltered && (
            <Button variant="outline" onClick={clearFilters}>Show all bank details</Button>
          )}
        </ConsoleListEmpty>
      );
    }

    return (
      <>
        <div className={styles.tableContainer}>
          <table className={styles.table}>
            <TableColumns />
            <thead>
              <tr>
                <SortableTh column="name" sort={sort}>Student</SortableTh>
                <SortableTh column="bank" sort={sort}>Bank account</SortableTh>
                <th>PAN and UPI</th>
                <th>PAN card</th>
                <SortableTh column="status" sort={sort}>Status</SortableTh>
                <SortableTh column="submitted" sort={sort}>Submitted</SortableTh>
                <th><span className={styles.srOnly}>Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.bankDetails.map((detail) => (
                <tr key={detail.id}>
                  <td>
                    <div className={styles.stack}>
                      <span className={styles.primaryLine} title={detail.studentName}>{detail.studentName}</span>
                      <span className={styles.secondaryLine} title={detail.studentEmail}>{detail.studentEmail}</span>
                    </div>
                  </td>
                  <td>
                    <div className={styles.stack}>
                      <span className={styles.valueLine} title={detail.bankName ?? undefined}>{detail.ageDeclaration === "minor" ? "Guardian review" : detail.bankName}</span>
                      <span className={styles.secondaryLine}>
                        {detail.ageDeclaration === "minor" ? "Below 18 · no bank details" : `${maskAccountNumber(detail.bankAccountNumber)}, ${detail.bankIfscCode ?? "—"}`}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className={styles.stack}>
                      <span className={styles.valueLine}>{detail.panNumber}</span>
                      <span className={styles.secondaryLine} title={detail.upiId || undefined}>
                        {detail.upiId || "No UPI"}
                      </span>
                    </div>
                  </td>
                  <td>{renderPanThumb(detail)}</td>
                  <td>
                    <div className={styles.stack}>
                      {renderStatusFlag(detail)}
                      {detail.verificationStatus === 'rejected' && detail.rejectionReason && (
                        <span className={styles.secondaryLine} title={detail.rejectionReason}>
                          {detail.rejectionReason}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={styles.date}>{formatDate(detail.updatedAt)}</td>
                  <td>{renderActions(detail)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.cardsContainer}>
          {data.bankDetails.map((detail) => (
            <article key={detail.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div className={styles.stack}>
                  <span className={styles.cardTitleLine}>
                    <span className={styles.truncate} title={detail.studentName}>{detail.studentName}</span>
                    {renderStatusFlag(detail)}
                  </span>
                  <span className={styles.secondaryLine} title={detail.studentEmail}>{detail.studentEmail}</span>
                </div>
                {renderActions(detail)}
              </div>
              {detail.verificationStatus === 'rejected' && detail.rejectionReason && (
                <p className={styles.cardReason}>Reason: {detail.rejectionReason}</p>
              )}
              <dl className={styles.cardStats}>
                <div className={styles.cardStat}><dt>{detail.ageDeclaration === "minor" ? "Review" : "Bank"}</dt><dd>{detail.ageDeclaration === "minor" ? "Guardian review" : detail.bankName}</dd></div>
                <div className={styles.cardStat}><dt>Account</dt><dd>{maskAccountNumber(detail.bankAccountNumber)}</dd></div>
                <div className={styles.cardStat}><dt>IFSC</dt><dd>{detail.bankIfscCode}</dd></div>
                <div className={styles.cardStat}><dt>PAN</dt><dd>{detail.panNumber}</dd></div>
                <div className={styles.cardStat}><dt>UPI</dt><dd>{detail.upiId || "Not given"}</dd></div>
                <div className={styles.cardStat}><dt>Submitted</dt><dd>{formatDate(detail.updatedAt)}</dd></div>
                <div className={styles.cardStat}><dt>PAN card</dt><dd>{renderPanThumb(detail)}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </>
    );
  };

  return (
    <>
      <Helmet>
        <title>Student bank details - Testkart Admin</title>
        <meta name="description" content="Student payout details awaiting verification." />
      </Helmet>
      <div className={styles.page}>
        <ConsolePageHeader title="Student bank details" />

        <ConsoleListToolbar
          tabs={STATUS_TABS}
          value={statusFilter}
          onValueChange={handleStatusChange}
          tabsLabel="Verification status"
          search={{
            value: searchTerm,
            onChange: setSearchTerm,
            placeholder: "Search by name, email or bank",
            label: "Search student bank details",
          }}
        />

        <div className={styles.results}>{renderContent()}</div>

        {data && data.totalPages > 1 && (
          <ConsoleListPagination
            page={data.currentPage}
            totalPages={data.totalPages}
            onPageChange={setPage}
          />
        )}
      </div>

      <Dialog open={dialogState === 'view' && !!selectedDetail} onOpenChange={(open) => !open && closeDialog()}>
        <ConsoleDialogContent size="xl">
          <ConsoleDialogHeader
            title={`Bank details for ${selectedDetail?.studentName ?? ""}`}
            description={selectedDetail?.studentEmail}
          >
            {selectedDetail && (
              <div className={styles.headerBadges}>
                <Badge variant={getStatusBadgeVariant(selectedDetail.verificationStatus)}>
                  {sentenceCase(selectedDetail.verificationStatus)}
                </Badge>
              </div>
            )}
          </ConsoleDialogHeader>
          {selectedDetail && (
            <ConsoleDialogBody>
              {selectedDetail.verificationStatus === 'rejected' && selectedDetail.rejectionReason && (
                <p className={styles.rejectionCallout}>
                  <strong>Rejection reason:</strong> {selectedDetail.rejectionReason}
                </p>
              )}
              <div className={styles.viewLayout}>
                <section className={styles.dialogBlock}>
                  <h3 className={styles.dialogBlockTitle}>Age and guardian information</h3>
                  <dl className={styles.detailsGrid}>
                    <div className={styles.detailItem}><dt>Age declaration</dt><dd>{selectedDetail.ageDeclaration==="adult"?"18 or older":selectedDetail.ageDeclaration==="minor"?"Below 18":"Not declared"}</dd></div>
                    {selectedDetail.ageDeclaration==="minor"&&<><div className={styles.detailItem}><dt>Guardian name</dt><dd>{selectedDetail.guardianName}</dd></div><div className={styles.detailItem}><dt>Relationship</dt><dd>{selectedDetail.guardianRelationship?.replace("_"," ")}</dd></div></>}
                  </dl>
                </section>
                <section className={styles.dialogBlock}>
                  <h3 className={styles.dialogBlockTitle}>Account</h3>
                  <dl className={styles.detailsGrid}>
                    <div className={styles.detailItem}>
                      <dt>Bank</dt>
                      <dd>{selectedDetail.bankName}</dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>Account holder</dt>
                      <dd>{selectedDetail.bankAccountHolderName}</dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>Account number</dt>
                      <dd>{selectedDetail.bankAccountNumber}</dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>IFSC code</dt>
                      <dd>{selectedDetail.bankIfscCode}</dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>PAN number</dt>
                      <dd>{selectedDetail.panNumber}</dd>
                    </div>
                    <div className={styles.detailItem}>
                      <dt>UPI</dt>
                      <dd>{selectedDetail.upiId || 'Not given'}</dd>
                    </div>
                  </dl>
                </section>
                <section className={styles.dialogBlock}>
                  <h3 className={styles.dialogBlockTitle}>PAN card</h3>
                  {selectedDetail.panCardImageBase64 ? (
                    <img
                      src={selectedDetail.panCardImageBase64}
                      alt={`PAN card for ${selectedDetail.studentName}`}
                      className={styles.fullPanImage}
                    />
                  ) : (
                    <p className={styles.naText}>No image uploaded</p>
                  )}
                </section>
              </div>
            </ConsoleDialogBody>
          )}
        </ConsoleDialogContent>
      </Dialog>

      <Dialog open={dialogState === 'verify' && !!selectedDetail} onOpenChange={(open) => !open && closeDialog()}>
        <ConsoleDialogContent size="sm">
          <ConsoleDialogHeader title="Manual bank and eligibility review" description="Review the identity and bank evidence before recording a decision. A guardian review alone does not authorize a payout." />
          <ConsoleDialogBody>
            <label htmlFor="payout-eligibility">Payout eligibility decision</label>
            <select id="payout-eligibility" value={eligibility} onChange={e=>setEligibility(e.target.value as typeof eligibility)} style={{width:"100%",padding:"0.65rem",border:"1px solid var(--border)",borderRadius:"0.5rem",background:"var(--surface)",color:"inherit"}}>
              <option value="">Choose review outcome</option>
              {selectedDetail?.ageDeclaration!=="minor"&&<><option value="unreviewed">Age not confirmed — hold payout</option>
              <option value="adult_verified">Adult identity and account ownership manually verified</option></>}
              <option value="minor_guardian_unverified">Minor — guardian eligibility not verified</option>
              <option value="minor_guardian_reviewed">Minor — guardian evidence reviewed; payout held</option>
            </select>
            {selectedDetail?.ageDeclaration==="minor"?<p>Guardian: {selectedDetail.guardianName} ({selectedDetail.guardianRelationship?.replace("_"," ")}). This information is self-declared and does not establish guardian consent. Payout remains held.</p>:<p>Only choose adult verified if the evidence confirms age and account ownership. No extra identity documents are collected by this screen.</p>}
          </ConsoleDialogBody>
          <ConsoleDialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button disabled={!eligibility||verifyMutation.isPending} onClick={handleVerify}>{verifyMutation.isPending?"Saving…":"Save manual review"}</Button>
          </ConsoleDialogFooter>
        </ConsoleDialogContent>
      </Dialog>

      <Dialog open={dialogState === 'reject' && !!selectedDetail} onOpenChange={(open) => !open && closeDialog()}>
        <ConsoleDialogContent size="sm">
          <ConsoleDialogHeader
            title="Reject these bank details?"
            description={
              <>Say what is wrong so <strong>{selectedDetail?.studentName}</strong> can fix it. They will see this reason.</>
            }
            icon={<XCircle size={20} />}
            tone="destructive"
          />
          <form onSubmit={handleSubmit(handleReject)}>
            <ConsoleDialogBody>
              <div className={styles.formGroup}>
                <label htmlFor="rejectionReason">Reason</label>
                <textarea
                  id="rejectionReason"
                  {...register("rejectionReason")}
                  className={styles.textarea}
                  rows={4}
                  placeholder="The PAN card image is too blurry to read"
                />
                {errors.rejectionReason && <p className={styles.errorMessage}>{errors.rejectionReason.message}</p>}
              </div>
            </ConsoleDialogBody>
            <ConsoleDialogFooter>
              <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
              <Button type="submit" variant="destructive" disabled={verifyMutation.isPending}>
                {verifyMutation.isPending ? "Rejecting..." : "Reject bank details"}
              </Button>
            </ConsoleDialogFooter>
          </form>
        </ConsoleDialogContent>
      </Dialog>
    </>
  );
};

export default AdminStudentBankDetailsPage;
