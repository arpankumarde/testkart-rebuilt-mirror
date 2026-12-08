import React, { useState, useMemo, useEffect } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Banknote,
  Calendar as CalendarIcon,
  CheckCircle,
  Clock,
  Download,
  Landmark,
  type LucideIcon,
  Tag,
  Undo2,
} from 'lucide-react';
import { DateRange } from 'react-day-picker';
import { addDays, format } from 'date-fns';
import Papa from 'papaparse';
import { useTeacherEarningsQuery } from '../helpers/useTeacherEarningsQuery';
import { useQuery } from '@tanstack/react-query';
import { getStudentAffiliateRewards } from '../endpoints/student/affiliate/rewards_GET.schema';
import { useTeacherBankDetailsQuery } from '../helpers/useTeacherBankDetails';
import { useEarningsBalance } from '../helpers/useTeacherSponsoredEnrollments';
import { useTeacherWithdrawals } from '../helpers/useTeacherWithdrawalQuery';
import { useWithdrawalDailyLock } from '../helpers/useWithdrawalDailyLock';
import { formatIstDateTime, WITHDRAWAL_DAILY_LIMIT_MESSAGE } from '../helpers/withdrawalDailyLimit';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { BankDetailsDialog } from '../components/BankDetailsDialog';
import { TeacherBankAccountDialog } from '../components/TeacherBankAccountDialog';
import { TeacherWithdrawalSection } from '../components/TeacherWithdrawalSection';
import { WithdrawalRequestDialog } from '../components/WithdrawalRequestDialog';
import { TeacherPageHeader } from '../components/TeacherPageHeader';
import { Popover, PopoverTrigger, PopoverContent } from '../components/Popover';
import { Calendar } from '../components/Calendar';
import { TeacherListPagination } from '../components/TeacherListPagination';
import { TeacherListToolbar, teacherToolbarControlClass } from '../components/TeacherListToolbar';
import { TeacherListEmpty } from '../components/TeacherListEmpty';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/Select';
import { SearchX } from 'lucide-react';
import type { TransactionType } from '../endpoints/teacher/earnings/list_GET.schema';
import styles from './teacher.earnings.module.css';

const MIN_WITHDRAWAL = 100;
const ITEMS_PER_PAGE = 20;

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type OpenDialog = 'account' | 'editBank' | 'withdraw' | null;

const LedgerRow = ({ label, value, isLoading }: { label: string; value: string; isLoading: boolean }) => (
  <div className={styles.ledgerRow}>
    <dt>{label}</dt>
    <dd>{isLoading ? <Skeleton style={{ height: '1.25rem', width: '96px' }} /> : value}</dd>
  </div>
);

/** Shown in place of an empty balance and an empty table until the first money arrives. */
const FirstEarningSteps = () => (
  <section className={styles.firstSteps} aria-labelledby="first-earning-title">
    <h2 id="first-earning-title" className={styles.firstStepsTitle}>How you get paid</h2>
    <p className={styles.firstStepsText}>Nothing has been earned yet. This is what happens after your first sale.</p>
    <ol className={styles.steps}>
      <li>
        <span className={styles.stepName}>A student buys one of your listings</span>
        <span className={styles.stepDetail}>Free listings bring students in; paid ones earn.</span>
      </li>
      <li>
        <span className={styles.stepName}>What you keep lands in your balance</span>
        <span className={styles.stepDetail}>
          That is the price after the platform fee (<Link to="/teacher/subscription" className={styles.introLink}>see your fee</Link>). A live test sale counts once the test ends.
        </span>
      </li>
      <li>
        <span className={styles.stepName}>Add your bank account at ₹{MIN_WITHDRAWAL}</span>
        <span className={styles.stepDetail}>We verify it once; after that it stays on file.</span>
      </li>
      <li>
        <span className={styles.stepName}>Withdraw to your bank</span>
        <span className={styles.stepDetail}>Request any amount from ₹{MIN_WITHDRAWAL} and track it on this page.</span>
      </li>
    </ol>
  </section>
);

const TeacherEarningsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: transactions, isFetching, error } = useTeacherEarningsQuery();
  const affiliateRewards = useQuery({queryKey:["teacher-affiliate-rewards"],queryFn:getStudentAffiliateRewards,staleTime:15000});
  const { data: bankDetails, isFetching: isFetchingBankDetails } = useTeacherBankDetailsQuery();
  const { data: balanceData, isFetching: isFetchingBalance, refetch: refetchBalance } = useEarningsBalance();
  const { data: withdrawalData, isFetching: isFetchingWithdrawals, refetch: refetchWithdrawals } = useTeacherWithdrawals();
  const dailyLock = useWithdrawalDailyLock(withdrawalData?.dailyLimit);

  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  // Defaults to all time, not the last 30 days: with a date filter on by
  // default most teachers never see more than a page of transactions, so
  // pagination looked broken even though the Previous/Next buttons were
  // there and working. The picker is still there to narrow the list down.
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionType | '__all'>('__all');
  const [currentPage, setCurrentPage] = useState(1);
  // The dashboard's "Withdrawals pending" tile links here with
  // ?filter=pending-withdrawals - land on the Withdrawals tab for it, same
  // as an explicit ?tab=withdrawals link.
  const [walletTab, setWalletTab] = useState<'transactions' | 'withdrawals'>(
    searchParams.get('filter') === 'pending-withdrawals' || searchParams.get('tab') === 'withdrawals'
      ? 'withdrawals'
      : 'transactions'
  );

  const handleWalletTabChange = (value: string) => {
    const tab = value === 'withdrawals' ? 'withdrawals' : 'transactions';
    setWalletTab(tab);
    setSearchParams((prev) => {
      if (tab === 'transactions') {
        prev.delete('tab');
      } else {
        prev.set('tab', tab);
      }
      return prev;
    }, { replace: true });
  };

  // The app never refetches a cached query on mount, so pull a fresh balance
  // and today's withdrawal state on arrival.
  useEffect(() => {
    refetchBalance();
    refetchWithdrawals();
  }, [refetchBalance, refetchWithdrawals]);

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    const term = searchTerm.trim().toLowerCase();
    return transactions.filter(t => {
      if (dateRange?.from) {
        if (!t.transactionDate) return false;
        const txDate = new Date(t.transactionDate);
        const from = dateRange.from;
        const to = dateRange.to ?? from;
        if (!(txDate >= from && txDate <= addDays(to, 1))) return false; // include the 'to' day
      }
      if (typeFilter !== '__all' && t.transactionType !== typeFilter) return false;
      if (term) {
        const haystack = `${t.testTitle} ${t.studentName}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
  }, [transactions, dateRange, typeFilter, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / ITEMS_PER_PAGE));
  const paginatedTransactions = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredTransactions.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredTransactions, currentPage]);

  const handleDateRangeChange = (range: DateRange | undefined) => {
    setDateRange(range);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(1);
  };

  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value as TransactionType | '__all');
    setCurrentPage(1);
  };

  // Balance and totals are lifetime figures, so the date range only narrows the table.
  const summary = useMemo(() => {
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const thisMonthEarnings = (transactions ?? [])
      .filter(t => t.transactionType === 'sale' && t.transactionDate && new Date(t.transactionDate) >= firstDayOfMonth && !(t.isLiveTest && !t.liveTestEnded))
      .reduce((acc, t) => acc + t.amountEarned, 0);

    return {
      availableBalance: balanceData?.withdrawableBalance ?? balanceData?.availableBalance ?? 0,
      totalEarnings: balanceData?.totalEarned ?? 0,
      totalBonuses: balanceData?.totalCampaignBonuses ?? 0,
      totalWithdrawn: (balanceData?.totalWithdrawn ?? 0) + (balanceData?.affiliateWithdrawn ?? 0),
      totalSales: balanceData?.breakdown.sales.count ?? 0,
      sponsoredCount: balanceData?.breakdown.sponsored.count ?? 0,
      thisMonthEarnings,
    };
  }, [transactions, balanceData]);

  const isBalanceLoading = isFetchingBalance && !balanceData;
  const isTransactionsLoading = isFetching && !transactions;
  const isBankLoading = isFetchingBankDetails && bankDetails === undefined;
  const isWithdrawalsLoading = isFetchingWithdrawals && !withdrawalData;
  // No money has ever moved. Free enrolments still list as ₹0 sales, so the
  // transactions table stays whenever it has rows.
  const neverEarned =
    !!balanceData && summary.totalEarnings === 0 && summary.availableBalance === 0 && summary.totalWithdrawn === 0 && !balanceData.affiliateCredited && !balanceData.affiliatePending;
  const showWallet = !neverEarned || (transactions?.length ?? 0) > 0;

  const hasMinimum = summary.availableBalance >= MIN_WITHDRAWAL;
  const bankStatusName = bankDetails?.verificationStatus ?? 'none';
  const canWithdraw =
    hasMinimum && bankStatusName === 'verified' && !isBalanceLoading && !isWithdrawalsLoading && !dailyLock.isLocked;

  const bankStatus: { Icon: LucideIcon; text: string; detail?: string } =
    dailyLock.isLocked
      ? {
          Icon: Clock,
          text: WITHDRAWAL_DAILY_LIMIT_MESSAGE,
          detail: dailyLock.lastRequestedAt ? `Last request: ${formatIstDateTime(dailyLock.lastRequestedAt)}` : undefined,
        }
      : bankStatusName === 'verified'
      ? { Icon: CheckCircle, text: hasMinimum ? 'Bank account verified. Ready to withdraw.' : 'Bank account verified. Withdrawals open at ₹100.' }
      : bankStatusName === 'pending'
        ? { Icon: Clock, text: 'Your bank account is being verified. Withdrawals open once it is.' }
        : bankStatusName === 'rejected'
          ? { Icon: AlertCircle, text: 'Your bank account was rejected. Open Bank account to see why.' }
          : { Icon: AlertCircle, text: hasMinimum ? 'Add a bank account to withdraw this balance.' : 'Withdrawals open at ₹100 and need a verified bank account.' };

  const closeDialog = (open: boolean) => {
    if (!open) setOpenDialog(null);
  };

  // A request made from another tab or the MCP tool locks the form here too.
  useEffect(() => {
    if (dailyLock.isLocked) setOpenDialog((current) => (current === 'withdraw' ? null : current));
  }, [dailyLock.isLocked]);

  const handleExportCSV = () => {
    if (!filteredTransactions || filteredTransactions.length === 0) return;

    const data = filteredTransactions.map((tx) => {
      const type = tx.transactionType as string;

      let itemTitle = tx.testTitle;
      let studentName = tx.studentName;

      if (type === 'sponsored') {
        itemTitle = `Sponsored: ${tx.studentName}`;
        studentName = tx.testTitle;
      } else if (type === 'prize_deduction') {
        studentName = `Winner: ${tx.studentName}`;
      } else if (type === 'subscription') {
        studentName = tx.studentName;
      } else if (type === 'campaign_bonus') {
        studentName = tx.studentName;
      } else {
        studentName = `by ${tx.studentName}`;
      }

      return {
        Date: tx.transactionDate ? format(new Date(tx.transactionDate), 'yyyy-MM-dd') : 'N/A',
        Type: tx.isRefunded ? 'Refunded' : type === 'sponsored' ? 'Sponsored' : type === 'prize_deduction' ? 'Prize Deduction' : type === 'subscription' ? 'Subscription' : type === 'campaign_bonus' ? 'Bonus' : type.charAt(0).toUpperCase() + type.slice(1),
        'Item Title': itemTitle,
        'Student Name': studentName,
        'Gross Amount': tx.grossAmount.toFixed(2),
        'Platform Fee %': type === 'withdrawal' || type === 'prize_deduction' || type === 'subscription' || type === 'campaign_bonus' ? '-' : `${tx.platformFeePercentage.toFixed(0)}%`,
        'Net Earnings': tx.amountEarned.toFixed(2),
        Coupon: tx.couponCode ?? '',
        'Coupon Discount': tx.couponDiscount !== undefined ? tx.couponDiscount.toFixed(2) : '',
        'Refunded On': tx.refundedAt ? format(new Date(tx.refundedAt), 'yyyy-MM-dd') : '',
        'Refund Reason': tx.refundReason ?? '',
      };
    });

    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);

    const fromStr = dateRange?.from ? format(dateRange.from, 'yyyy-MM-dd') : 'all';
    const toStr = dateRange?.to ? format(dateRange.to, 'yyyy-MM-dd') : 'all';

    link.setAttribute('download', `testkart-earnings-${fromStr}-${toStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      <Helmet>
        <title>My Earnings - Testkart</title>
        <meta name="description" content="View your earnings, transactions, and detailed sales data." />
      </Helmet>
      <div className={styles.page}>
        <TeacherPageHeader title="Earnings">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                <CalendarIcon size={16} />
                <span>
                  {dateRange?.from ? (
                    dateRange.to ? (
                      `${format(dateRange.from, "LLL dd, y")} - ${format(dateRange.to, "LLL dd, y")}`
                    ) : (
                      format(dateRange.from, "LLL dd, y")
                    )
                  ) : (
                    "Select date range"
                  )}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent removeBackgroundAndPadding align="end">
              <Calendar
                mode="range"
                defaultMonth={dateRange?.from}
                selected={dateRange}
                onSelect={handleDateRangeChange}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
          <Button
            variant="outline"
            onClick={handleExportCSV}
            disabled={isFetching || filteredTransactions.length === 0}
          >
            <Download size={16} />
            Export CSV
          </Button>
        </TeacherPageHeader>

        {neverEarned ? (
          <FirstEarningSteps />
        ) : (
        <>
        <div className={styles.summary}>
          <section className={styles.balance} aria-labelledby="balance-label">
            <div className={styles.balanceHead}>
              <h2 id="balance-label" className={styles.balanceLabel}>Available to withdraw</h2>
              {isBalanceLoading ? (
                <Skeleton className={styles.balanceSkeleton} />
              ) : (
                <p className={styles.balanceValue}>{rupees.format(summary.availableBalance)}</p>
              )}
              <p className={styles.balanceNote}>
                Includes eligible credited affiliate earnings. Affiliate earnings are available for withdrawals only.
              </p>
            </div>

            <div className={styles.balanceFoot}>
              {isBankLoading || isWithdrawalsLoading ? (
                <Skeleton className={styles.statusSkeleton} />
              ) : (
                <p className={styles.bankStatus} role="status">
                  <bankStatus.Icon size={16} aria-hidden="true" />
                  <span>
                    {bankStatus.text}
                    {bankStatus.detail && <span className={styles.statusDetail}>{bankStatus.detail}</span>}
                  </span>
                </p>
              )}
              <div className={styles.balanceActions}>
                <Button
                  size="lg"
                  className={styles.withdrawButton}
                  onClick={() => setOpenDialog('withdraw')}
                  disabled={!canWithdraw}
                >
                  <Banknote aria-hidden="true" />
                  Withdraw
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className={styles.bankButton}
                  onClick={() => setOpenDialog('account')}
                >
                  <Landmark aria-hidden="true" />
                  Bank account
                </Button>
              </div>
            </div>
          </section>

          <section className={`${styles.panel} ${styles.totals}`} aria-label="Earnings totals">
            <dl className={styles.ledger}>
              <LedgerRow label="Earned this month" value={rupees.format(summary.thisMonthEarnings)} isLoading={isTransactionsLoading} />
              <LedgerRow label="Earned in total" value={rupees.format(summary.totalEarnings)} isLoading={isBalanceLoading} />
              {summary.totalBonuses > 0 && (
                <LedgerRow label="Bonuses" value={rupees.format(summary.totalBonuses)} isLoading={isBalanceLoading} />
              )}
              <LedgerRow label="Affiliate balance available" value={rupees.format(balanceData?.affiliateAvailable ?? 0)} isLoading={isBalanceLoading} />
              <LedgerRow label="Withdrawn in total" value={rupees.format(summary.totalWithdrawn)} isLoading={isBalanceLoading} />
              <LedgerRow label="Sales" value={summary.totalSales.toLocaleString('en-IN')} isLoading={isBalanceLoading} />
              <LedgerRow label="Sponsored students" value={summary.sponsoredCount.toLocaleString('en-IN')} isLoading={isBalanceLoading} />
            </dl>
          </section>
        </div>

        </>
        )}

        <section className={styles.panel} aria-label="Affiliate rewards">
          <div className={styles.panelHead}><h2 className={styles.panelTitle}>Affiliate earnings</h2><p className={styles.intro}>Qualifying educational referrals are credited after the seven-day refund protection period. Verified adult teachers can withdraw credited commissions using the existing wallet process. They cannot be spent on prize funding.</p></div>
          <dl className={styles.ledger}><LedgerRow label="Approved, awaiting credit" value={affiliateRewards.data?rupees.format(affiliateRewards.data.pending):"—"} isLoading={affiliateRewards.isLoading}/><LedgerRow label="Credited referral rewards (lifetime)" value={affiliateRewards.data?rupees.format(affiliateRewards.data.credited):"—"} isLoading={affiliateRewards.isLoading}/><LedgerRow label="Affiliate balance" value={rupees.format(Math.max(0,(balanceData?.affiliateCredited ?? 0)-(balanceData?.affiliateWithdrawn ?? 0)-(balanceData?.affiliateReserved ?? 0)))} isLoading={isBalanceLoading}/><LedgerRow label="Available to withdraw" value={rupees.format(balanceData?.affiliateAvailable ?? 0)} isLoading={isBalanceLoading}/><LedgerRow label="Pending withdrawals" value={rupees.format(balanceData?.affiliateReserved ?? 0)} isLoading={isBalanceLoading}/></dl>
          {balanceData && !balanceData.affiliateEligible && balanceData.affiliateCredited > 0 && <p className={styles.intro}>Affiliate withdrawals are on hold until an admin confirms adult eligibility and verifies your bank details.</p>}
          <Button variant="outline" asChild><Link to="/teacher/affiliate">View affiliate dashboard</Link></Button>
        </section>
        {showWallet && (
        <section className={styles.panel} aria-labelledby="wallet-title">
          <div className={styles.panelHead}>
            <h2 id="wallet-title" className={styles.panelTitle}>Wallet</h2>
            <p className={styles.intro}>
              Every figure is what you keep after the platform fee, and each sale keeps the rate it
              was sold at - <Link to="/teacher/subscription" className={styles.introLink}>see your current fee</Link>.
              Sponsorships paid from your balance and subscription payments come out of it;
              sponsorships paid online are listed for reference only. A refunded sale stays in the
              list, marked refunded, and you keep nothing from it.
            </p>
          </div>

          <TeacherListToolbar
            tabs={[
              { value: 'transactions', label: 'Transactions', count: transactions?.length },
              { value: 'withdrawals', label: 'Withdrawals', count: withdrawalData?.withdrawals.length },
            ]}
            value={walletTab}
            onValueChange={handleWalletTabChange}
            tabsLabel="Wallet view"
            panelId="wallet-view"
            search={
              walletTab === 'transactions'
                ? {
                    value: searchTerm,
                    onChange: handleSearchChange,
                    placeholder: 'Search by student or item',
                    label: 'Search transactions',
                  }
                : undefined
            }
          >
            {walletTab === 'transactions' && (
              <Select value={typeFilter} onValueChange={handleTypeFilterChange}>
                <SelectTrigger className={teacherToolbarControlClass} aria-label="Filter by transaction type">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all">All types</SelectItem>
                  <SelectItem value="sale">Sale</SelectItem>
                  <SelectItem value="sponsored">Sponsored</SelectItem>
                  <SelectItem value="subscription">Subscription</SelectItem>
                  <SelectItem value="prize_deduction">Live test prize</SelectItem>
                  <SelectItem value="campaign_bonus">Bonus</SelectItem>
                  <SelectItem value="withdrawal">Withdrawal</SelectItem>
                </SelectContent>
              </Select>
            )}
          </TeacherListToolbar>

          <div id="wallet-view">
          {walletTab === 'withdrawals' ? (
            <TeacherWithdrawalSection
              hideChrome
              isLayoutPending={isBalanceLoading || isTransactionsLoading || isBankLoading}
            />
          ) : (
          <>
          {error && (
            <div className={styles.error} role="alert">
              Could not load transactions: {error instanceof Error ? error.message : 'an unknown error occurred'}.
            </div>
          )}

          {!isTransactionsLoading && paginatedTransactions.length === 0 && (searchTerm || typeFilter !== '__all') ? (
            <TeacherListEmpty
              icon={<SearchX size={26} />}
              title="No transactions match your filters"
              description="Try a different search term, or widen the type filter or date range."
            >
              <Button
                variant="outline"
                onClick={() => {
                  setSearchTerm('');
                  setTypeFilter('__all');
                }}
              >
                Clear filters
              </Button>
            </TeacherListEmpty>
          ) : (
          <>
          <div className={styles.results}>
            <table className={styles.table} aria-label="Transactions">
              <colgroup>
                <col className={styles.colDate} />
                <col className={styles.colType} />
                <col />
                <col className={styles.colMoney} />
                <col className={styles.colFee} />
                <col className={styles.colMoney} />
              </colgroup>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Details</th>
                  <th className={styles.numeric}>Price paid</th>
                  <th className={styles.numeric}>Testkart fee</th>
                  <th className={styles.numeric}>You keep</th>
                </tr>
              </thead>
              <tbody>
                {isTransactionsLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td><Skeleton style={{ height: '1.25rem', width: '88px' }} /></td>
                      <td><Skeleton style={{ height: '1.25rem', width: '72px' }} /></td>
                      <td><Skeleton style={{ height: '1.25rem', width: '200px', maxWidth: '100%' }} /></td>
                      <td className={styles.numeric}><Skeleton style={{ height: '1.25rem', width: '72px', marginLeft: 'auto' }} /></td>
                      <td className={styles.numeric}><Skeleton style={{ height: '1.25rem', width: '40px', marginLeft: 'auto' }} /></td>
                      <td className={styles.numeric}><Skeleton style={{ height: '1.25rem', width: '72px', marginLeft: 'auto' }} /></td>
                    </tr>
                  ))
                ) : paginatedTransactions.length > 0 ? (
                  paginatedTransactions.map((tx, i) => {
                    const txType = tx.transactionType as string; // Cast for potentially new types like 'sponsored'
                    const isRefunded = !!tx.isRefunded;
                    const isPendingLiveTest = !!tx.isLiveTest && !tx.liveTestEnded && !isRefunded;
                    const isBonus = txType === 'campaign_bonus';
                    const hasNoFee = txType === 'withdrawal' || txType === 'prize_deduction' || txType === 'subscription' || isBonus;
                    const netClass =
                      isRefunded ? styles.amountRefunded :
                      txType === 'sale' && !isPendingLiveTest ? styles.amountEarned :
                      txType === 'sale' && isPendingLiveTest ? styles.amountPending :
                      isBonus && tx.amountEarned > 0 ? styles.amountEarned :
                      hasNoFee ? styles.amountOut :
                      txType === 'sponsored' && tx.amountEarned !== 0 ? styles.amountOut :
                      styles.amountNeutral;

                    return (
                      <tr key={i}>
                        <td className={styles.date}>{tx.transactionDate ? format(new Date(tx.transactionDate), 'MMM dd, yyyy') : 'N/A'}</td>
                        <td>
                          <span className={`${styles.typeBadge} ${isRefunded ? styles.refunded : styles[txType]}`}>
                            {isRefunded
                              ? 'Refunded'
                              : txType === 'sponsored'
                                ? 'Sponsored'
                                : txType === 'prize_deduction'
                                  ? 'Live test prize'
                                  : txType === 'subscription'
                                    ? 'Subscription'
                                    : isBonus
                                      ? 'Bonus'
                                      : txType === 'withdrawal'
                                        ? 'Withdrawal'
                                        : txType === 'sale'
                                          ? 'Sale'
                                          : txType.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td>
                          <div className={styles.detailsCell}>
                            {txType === 'sponsored' ? (
                              <>
                                <span className={styles.itemTitle}>Sponsored: {tx.studentName}</span>
                                <span className={styles.counterparty}>{tx.testTitle}</span>
                              </>
                            ) : txType === 'prize_deduction' ? (
                              <>
                                <span className={styles.itemTitle}>{tx.testTitle}</span>
                                <span className={styles.counterparty}>Winner: {tx.studentName}</span>
                              </>
                            ) : txType === 'subscription' || isBonus ? (
                              <>
                                <span className={styles.itemTitle}>{tx.testTitle}</span>
                                <span className={styles.counterparty}>{tx.studentName}</span>
                              </>
                            ) : (
                              <>
                                <span className={styles.itemTitle}>{tx.testTitle}</span>
                                <span className={styles.counterparty}>by {tx.studentName}</span>
                              </>
                            )}
                            {isPendingLiveTest && (
                              <span className={styles.pendingNote}>
                                <Clock size={12} aria-hidden="true" />
                                Credited after the live test ends and prizes are paid
                              </span>
                            )}
                            {isRefunded && (
                              <span className={styles.refundNote}>
                                <Undo2 size={12} aria-hidden="true" />
                                <span>
                                  Refunded{tx.refundedAt ? ` on ${format(new Date(tx.refundedAt), 'MMM dd, yyyy')}` : ''}
                                  {tx.refundReason ? `: ${tx.refundReason}` : ''}
                                </span>
                              </span>
                            )}
                            {tx.couponCode && (
                              <span className={styles.couponNote}>
                                <Tag size={12} aria-hidden="true" />
                                Coupon <span className={styles.couponCode}>{tx.couponCode}</span>
                                {tx.couponDiscount !== undefined && <span>{rupees.format(tx.couponDiscount)} off</span>}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={styles.numeric} data-label="Gross">
                          {rupees.format(tx.grossAmount)}
                          {txType === 'sponsored' && <span className={styles.cellNote}>Testkart's share</span>}
                        </td>
                        <td className={styles.numeric} data-label="Fee">
                          {hasNoFee ? '-' : `${tx.platformFeePercentage.toFixed(0)}%`}
                        </td>
                        <td className={`${styles.numeric} ${netClass}`} data-label="You keep">
                          {txType === 'sponsored' && tx.amountEarned === 0 ? '-' : rupees.format(tx.amountEarned)}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr className={styles.emptyRow}>
                    <td colSpan={6}>
                      {dateRange?.from ? "Nothing in this date range. Widen the range to see more." : "No transactions yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <TeacherListPagination
              page={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          )}
          </>
          )}
          </>
          )}
          </div>
        </section>
        )}

        <TeacherBankAccountDialog
          open={openDialog === 'account'}
          onOpenChange={closeDialog}
          bankDetails={bankDetails ?? null}
          canManage={hasMinimum}
          onEdit={() => setOpenDialog('editBank')}
        />
        <BankDetailsDialog
          open={openDialog === 'editBank'}
          onOpenChange={closeDialog}
          existingDetails={bankDetails ?? null}
        />
        <WithdrawalRequestDialog
          open={openDialog === 'withdraw'}
          onOpenChange={closeDialog}
          availableBalance={summary.availableBalance}
        />
      </div>
    </>
  );
};

export default TeacherEarningsPage;