import React, { useState, useEffect } from "react";
import { Helmet } from "react-helmet";
import { useAdminStudentsQuery } from "../helpers/useAdminStudents";
import { useImpersonateMutation } from "../helpers/useImpersonation";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { Skeleton } from "../components/Skeleton";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { ConsoleListToolbar, consoleToolbarControlClass } from "../components/ConsoleListToolbar";
import { ConsoleListEmpty } from "../components/ConsoleListEmpty";
import { ConsoleListPagination } from "../components/ConsoleListPagination";
import { AdminAccountStatusDialog, AccountStatusTarget } from "../components/AdminAccountStatusDialog";
import { AdminLoginLinkDialog, LoginLinkTarget } from "../components/AdminLoginLinkDialog";
import { AdminStudentDetailsDialog } from "../components/AdminStudentDetailsDialog";
import { AdminSignupChannelFilter } from "../components/AdminSignupChannelFilter";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/Tooltip";
import {
  UserX,
  LogIn,
  Link2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Ban,
  Eye,
  UserCheck,
} from "lucide-react";
import { StudentAdminView } from "../endpoints/admin/students/list_GET.schema";
import { formatIstDateTime } from "../helpers/accountStatus";
import { signInMethodLabel, signupSourceLabel, type SignupChannel } from "../helpers/signupOrigin";
import styles from "./admin.students.module.css";

type SortableColumn = "name" | "email" | "createdAt" | "enrolledTestsCount" | "totalSpent";

const SORTABLE_COLUMNS: { value: SortableColumn; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "createdAt", label: "Registered" },
  { value: "enrolledTestsCount", label: "Enrolled tests" },
  { value: "totalSpent", label: "Total spent" },
];

const defaultSortOrder = (col: SortableColumn): "asc" | "desc" => {
  if (col === "name" || col === "email") return "asc";
  return "desc";
};

const formatCurrency = (amount: number): string => `₹${amount.toLocaleString("en-IN")}`;

const formatDate = (date: Date | null): string => {
  if (!date) return "Not recorded";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
};

const sourceOf = (student: StudentAdminView): string =>
  student.signup ? signupSourceLabel(student.signup) : "Not recorded";

const isSourceKnown = (student: StudentAdminView): boolean =>
  !!student.signup && student.signup.channel !== "unknown" && student.signup.channel !== "untracked";

/* Shared by the loading and loaded tables so the columns do not jump. */
const TableColumns = () => (
  <colgroup>
    <col />
    <col className={styles.colPhone} />
    <col className={styles.colEnrolled} />
    <col className={styles.colMoney} />
    <col className={styles.colSource} />
    <col className={styles.colDate} />
    <col className={styles.colActions} />
  </colgroup>
);

const StudentRowSkeleton = () => (
  <tr>
    <td>
      <div className={styles.stack}>
        <Skeleton style={{ height: "0.875rem", width: "60%" }} />
        <Skeleton style={{ height: "0.75rem", width: "80%" }} />
      </div>
    </td>
    <td>
      <Skeleton style={{ height: "0.875rem", width: "5rem" }} />
    </td>
    <td>
      <Skeleton style={{ height: "0.875rem", width: "1.25rem", marginLeft: "auto" }} />
    </td>
    <td>
      <Skeleton style={{ height: "0.875rem", width: "3.5rem", marginLeft: "auto" }} />
    </td>
    <td>
      <div className={styles.stack}>
        <Skeleton style={{ height: "0.875rem", width: "75%" }} />
        <Skeleton style={{ height: "0.75rem", width: "50%" }} />
      </div>
    </td>
    <td>
      <Skeleton style={{ height: "0.875rem", width: "5rem" }} />
    </td>
    <td>
      <Skeleton style={{ height: "1.5rem", width: "7.5rem", marginLeft: "auto" }} />
    </td>
  </tr>
);

const StudentCardSkeleton = () => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.stack}>
        <Skeleton style={{ height: "1rem", width: "9rem", maxWidth: "100%" }} />
        <Skeleton style={{ height: "0.75rem", width: "12rem", maxWidth: "100%" }} />
      </div>
      <Skeleton style={{ height: "2rem", width: "4rem", flexShrink: 0 }} />
    </div>
    <div className={styles.cardStats}>
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} style={{ height: "2rem", width: "100%" }} />
      ))}
    </div>
  </div>
);

interface SortIconProps {
  column: SortableColumn;
  sortBy: SortableColumn;
  sortOrder: "asc" | "desc";
}

const SortIcon = ({ column, sortBy, sortOrder }: SortIconProps) => {
  if (sortBy !== column) {
    return <ArrowUpDown className={styles.sortIcon} aria-hidden="true" />;
  }
  if (sortOrder === "asc") {
    return <ArrowUp className={`${styles.sortIcon} ${styles.sortIconActive}`} aria-hidden="true" />;
  }
  return <ArrowDown className={`${styles.sortIcon} ${styles.sortIconActive}`} aria-hidden="true" />;
};

const AdminStudentsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<SortableColumn>("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [statusTarget, setStatusTarget] = useState<AccountStatusTarget | null>(null);
  const [linkTarget, setLinkTarget] = useState<LoginLinkTarget | null>(null);
  const [signupChannel, setSignupChannel] = useState<SignupChannel | undefined>(undefined);
  const [selectedStudent, setSelectedStudent] = useState<StudentAdminView | null>(null);

  const { data, isFetching, isError, error, refetch } = useAdminStudentsQuery({
    page,
    search: searchTerm,
    sortBy,
    sortOrder,
    signupChannel,
  });

  const impersonateMutation = useImpersonateMutation();

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [sortBy, sortOrder, signupChannel]);

  const handleSort = (column: SortableColumn) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder(defaultSortOrder(column));
    }
  };

  const openStatusDialog = (student: StudentAdminView) =>
    setStatusTarget({
      id: student.id,
      name: student.fullName,
      role: "student",
      accountStatus: student.accountStatus,
      suspendedUntil: student.suspendedUntil,
      suspensionReason: student.suspensionReason,
      suspendedAt: student.suspendedAt,
      suspendedBy: student.suspendedBy,
    });

  const renderSortableHeader = (column: SortableColumn, label: string, numeric = false) => {
    const isActive = sortBy === column;
    return (
      <th
        className={numeric ? styles.num : undefined}
        aria-sort={isActive ? (sortOrder === "asc" ? "ascending" : "descending") : "none"}
      >
        <button type="button" className={styles.sortButton} onClick={() => handleSort(column)}>
          {label}
          <SortIcon column={column} sortBy={sortBy} sortOrder={sortOrder} />
        </button>
      </th>
    );
  };

  const renderIdentity = (student: StudentAdminView) => (
    <span className={styles.primaryLine}>
      <button
        type="button"
        className={styles.nameButton}
        title={student.fullName}
        onClick={() => setSelectedStudent(student)}
      >
        {student.fullName}
      </button>
      {student.accountStatus === "banned" && (
        <Badge variant="destructive" className={styles.flag}>Banned</Badge>
      )}
      {student.accountStatus === "suspended" && (
        <Badge
          variant="destructive"
          className={styles.flag}
          title={student.suspendedUntil ? `Until ${formatIstDateTime(student.suspendedUntil)}` : "Until lifted"}
        >
          Suspended
        </Badge>
      )}
    </span>
  );

  const renderActions = (student: StudentAdminView) => {
    const blocked = student.accountStatus !== "active";
    const statusLabel = blocked ? "Reactivate" : "Suspend or ban";
    return (
    <div className={styles.rowActions}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-md"
            className={styles.iconButton}
            aria-label={`View details of ${student.fullName}`}
            onClick={() => setSelectedStudent(student)}
          >
            <Eye />
          </Button>
        </TooltipTrigger>
        <TooltipContent>View details</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-md"
            className={styles.iconButton}
            aria-label={`Log in as ${student.fullName}`}
            onClick={() => impersonateMutation.mutate({ userId: student.id })}
            disabled={impersonateMutation.isPending}
          >
            <LogIn />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Log in as</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-md"
            className={styles.iconButton}
            aria-label={`Sign-in link for ${student.fullName}`}
            onClick={() => setLinkTarget({ id: student.id, name: student.fullName, role: "student" })}
            disabled={blocked}
          >
            <Link2 />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{blocked ? "Reactivate the account to make a sign-in link" : "Sign-in link"}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-md"
            className={`${styles.iconButton} ${blocked ? "" : styles.iconButtonDanger}`}
            aria-label={`${statusLabel} ${student.fullName}`}
            onClick={() => openStatusDialog(student)}
          >
            {blocked ? <UserCheck /> : <Ban />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{statusLabel}</TooltipContent>
      </Tooltip>
    </div>
    );
  };

  const renderContent = () => {
    if (isFetching) {
      return (
        <>
          <div className={styles.tableContainer}>
            <table className={styles.table}>
              <TableColumns />
              <tbody>
                {Array.from({ length: 10 }).map((_, i) => <StudentRowSkeleton key={i} />)}
              </tbody>
            </table>
          </div>
          <div className={styles.cardsContainer}>
            {Array.from({ length: 4 }).map((_, i) => <StudentCardSkeleton key={i} />)}
          </div>
        </>
      );
    }

    if (isError) {
      return (
        <ConsoleListEmpty
          tone="error"
          icon={<AlertCircle size={24} />}
          title="Could not load the students"
          description={error instanceof Error ? error.message : "The request did not come back. Check your connection and try again."}
        >
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </ConsoleListEmpty>
      );
    }

    if (!data || data.students.length === 0) {
      const filtered = !!searchTerm || !!signupChannel;
      return (
        <ConsoleListEmpty
          icon={<UserX size={24} />}
          title={filtered ? "No students match" : "No students yet"}
          description={
            searchTerm
              ? `Nothing found for "${searchTerm}". Try a different name or email.`
              : signupChannel
                ? "Nobody has signed up from this source."
                : "Students who sign up will be listed here."
          }
        >
          {filtered && (
            <Button
              variant="outline"
              onClick={() => {
                setSearchTerm("");
                setSignupChannel(undefined);
              }}
            >
              Clear filters
            </Button>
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
                {renderSortableHeader("name", "Student")}
                <th>Phone</th>
                {renderSortableHeader("enrolledTestsCount", "Enrolled", true)}
                {renderSortableHeader("totalSpent", "Spent", true)}
                <th>Source</th>
                {renderSortableHeader("createdAt", "Registered")}
                <th><span className={styles.srOnly}>Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((student) => (
                <tr key={student.id}>
                  <td>
                    <div className={styles.stack}>
                      {renderIdentity(student)}
                      <span className={styles.secondaryLine} title={student.email}>{student.email}</span>
                    </div>
                  </td>
                  <td>
                    <span className={student.mobileNumber ? styles.valueLine : styles.emptyLine}>
                      {student.mobileNumber || "Not given"}
                    </span>
                  </td>
                  <td className={`${styles.num} ${student.enrolledTestsCount === 0 ? styles.zero : ""}`}>
                    {student.enrolledTestsCount}
                  </td>
                  <td
                    className={`${styles.num} ${student.totalSpent === 0 ? styles.zero : ""}`}
                    title={formatCurrency(student.totalSpent)}
                  >
                    {formatCurrency(student.totalSpent)}
                  </td>
                  <td>
                    <div className={styles.stack}>
                      <span
                        className={isSourceKnown(student) ? styles.valueLine : styles.emptyLine}
                        title={sourceOf(student)}
                      >
                        {sourceOf(student)}
                      </span>
                      {student.signup?.method && (
                        <span className={styles.secondaryLine}>{signInMethodLabel(student.signup.method)}</span>
                      )}
                    </div>
                  </td>
                  <td className={styles.date}>{formatDate(student.createdAt)}</td>
                  <td>{renderActions(student)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.cardsContainer}>
          {data.students.map((student) => (
            <article key={student.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div className={styles.stack}>
                  {renderIdentity(student)}
                  <span className={styles.secondaryLine} title={student.email}>{student.email}</span>
                </div>
                {renderActions(student)}
              </div>
              <dl className={styles.cardStats}>
                <div className={styles.cardStat}>
                  <dt>Phone</dt>
                  <dd>{student.mobileNumber || "Not given"}</dd>
                </div>
                <div className={styles.cardStat}>
                  <dt>Enrolled</dt>
                  <dd className={student.enrolledTestsCount === 0 ? styles.zero : undefined}>
                    {student.enrolledTestsCount}
                  </dd>
                </div>
                <div className={styles.cardStat}>
                  <dt>Spent</dt>
                  <dd className={student.totalSpent === 0 ? styles.zero : undefined}>
                    {formatCurrency(student.totalSpent)}
                  </dd>
                </div>
                <div className={styles.cardStat}>
                  <dt>Source</dt>
                  <dd className={isSourceKnown(student) ? undefined : styles.zero}>{sourceOf(student)}</dd>
                </div>
                <div className={styles.cardStat}>
                  <dt>Registered</dt>
                  <dd>{formatDate(student.createdAt)}</dd>
                </div>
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
        <title>Students - Testkart Admin</title>
        <meta name="description" content="Students on the Testkart platform." />
      </Helmet>
      <div className={styles.page}>
        <ConsolePageHeader title="Students" />

        <ConsoleListToolbar
          tabs={data ? [{ value: "all", label: "All students", count: data.totalCount }] : undefined}
          value="all"
          tabsLabel="Students"
          search={{
            value: searchTerm,
            onChange: setSearchTerm,
            placeholder: "Search by name or email",
            label: "Search students",
          }}
        >
          <AdminSignupChannelFilter side="student" value={signupChannel} onChange={setSignupChannel} />
          <Select
            value={sortBy}
            onValueChange={(val) => {
              const col = val as SortableColumn;
              setSortBy(col);
              setSortOrder(defaultSortOrder(col));
            }}
          >
            <SelectTrigger className={consoleToolbarControlClass} aria-label="Sort students by">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              {SORTABLE_COLUMNS.map((col) => (
                <SelectItem key={col.value} value={col.value}>
                  {col.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon-lg"
            className={`${styles.iconButton} ${styles.sortDirection}`}
            aria-label={sortOrder === "asc" ? "Sort descending" : "Sort ascending"}
            onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
          >
            {sortOrder === "asc" ? <ArrowUp /> : <ArrowDown />}
          </Button>
        </ConsoleListToolbar>

        <div className={styles.results}>{renderContent()}</div>

        {data && data.totalPages > 1 && (
          <ConsoleListPagination
            page={data.currentPage}
            totalPages={data.totalPages}
            onPageChange={setPage}
          />
        )}
      </div>

      <AdminStudentDetailsDialog student={selectedStudent} onClose={() => setSelectedStudent(null)} />
      <AdminAccountStatusDialog target={statusTarget} onClose={() => setStatusTarget(null)} />
      <AdminLoginLinkDialog target={linkTarget} onClose={() => setLinkTarget(null)} />
    </>
  );
};

export default AdminStudentsPage;
