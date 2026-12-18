import React, { useState, useEffect } from "react";
import { Helmet } from "react-helmet";
import { SalesContactView, SalesContactSort } from "../endpoints/admin/sales/contacts_GET.schema";
import { 
  useAdminSalesContactsQuery, 
  useAdminSalesTeamQuery,
  useBulkAssignSalesContactsMutation,
  useSyncSalesContactsMutation
} from "../helpers/useAdminSalesContacts";
import { useAdminAuth } from "../helpers/useAdminAuth";
import { useListUrlParams } from "../helpers/useListUrlParams";
import { useRefetchOnLinkArrival } from "../helpers/useRefetchOnLinkArrival";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/Select";
import { RefreshCw, X, Search, SlidersHorizontal, RotateCw } from "lucide-react";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { ConsoleListPagination } from "../components/ConsoleListPagination";
import { ConsoleFilterNotice } from "../components/ConsoleFilterNotice";
import {
  SalesStage,
  SalesStageArrayValues,
  SalesContactSource,
  SalesContactSourceArrayValues,
} from "../helpers/schema";
import { TeacherProfileDialog } from "../components/TeacherProfileDialog";
import { TeacherAdminView } from "../endpoints/admin/teachers/list_GET.schema";
import { AdminSalesList } from "../components/AdminSalesList";
import { STAGE_OPTIONS } from "../helpers/adminSalesUtils";
import type { SortOrder } from "../helpers/useTableSort";
import styles from "./admin.sales.module.css";
import { tags, channels, ranges, timelines } from "../helpers/teacherLeadProfile";
import { OCCUPATION_OPTIONS } from "../helpers/teacherOccupation";
const profileFilters = [...new Set(["White-label","Contact","Teacher enquiry",...tags,...OCCUPATION_OPTIONS,...channels,...ranges,...timelines])];

const LIST_FILTERS = ["overdue"] as const;
type ListFilter = (typeof LIST_FILTERS)[number];

type HeaderSort = Exclude<SalesContactSort, "newest">;

const defaultSortOrder = (sort: SalesContactSort): SortOrder => (sort === "newest" ? "desc" : "asc");

const mapContactToTeacherView = (contact: SalesContactView): TeacherAdminView => {
  return {
    // Website demo leads have no user account yet; AdminSalesList only offers
    // "View Profile" when userId is set, so this fallback is never rendered.
    id: contact.userId ?? 0,
    fullName: contact.displayName,
    email: contact.email || "Not given",
    mobileNumber: contact.mobileNumber,
    academyName: contact.academyName,
    createdAt: contact.signedUpAt,
    isActive: true,
    accountStatus: "active",
    suspendedUntil: null,
    suspensionReason: null,
    suspendedAt: null,
    suspendedBy: null,
    isVerified: false,
    drmEnabled: false,
    relationshipManagerId: null,
    relationshipManagerName: null,
    testsCount: 0,
    bundlesCount: 0,
    coursesCount: 0,
    liveTestsCount: 0,
    productsCount: 0,
    totalEarnings: 0,
    onboardingCompleted: contact.onboardingCompleted,
    instituteType: null,
    location: contact.location,
    bio: contact.bio,
    tagline: contact.tagline,
    expertiseAreas: contact.expertiseAreas,
    languages: contact.languages,
    socialLinks: null,
    yearsOfExperience: null,
    teachingCategories: contact.teachingCategories,
    targetExams: contact.targetExams,
    teachingExperienceLevel: contact.teachingExperienceLevel,
    currentOccupation: contact.currentOccupation,
    goals: contact.goals,
    discoverySource: contact.discoverySource,
    schoolCollegeName: contact.schoolCollegeName,
    signupSource: contact.signupSource,
    productInterest: contact.productInterest,
    websiteUrl: null,
  };
};

const StatCardSkeleton = () => (
  <div className={styles.statCard}>
    <Skeleton style={{ height: '1rem', width: '80px', marginBottom: 'var(--spacing-2)' }} />
    <Skeleton style={{ height: '1.25rem', width: '40px' }} />
  </div>
);

const AdminSalesPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [query,setQuery]=useState("");
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [onboarding,setOnboarding]=useState<"complete"|"pending"|"guest"|"__empty">("__empty");
  useEffect(()=>{const id=setTimeout(()=>setQuery(searchTerm.trim()),300);return ()=>clearTimeout(id)},[searchTerm]);
  const [leadTag,setLeadTag] = useState("__empty");
  const { read, write } = useListUrlParams();
  const stageFilter = read<SalesStage | "__empty">("stage", SalesStageArrayValues, "__empty");
  const sourceFilter = read<SalesContactSource | "__empty">("source", SalesContactSourceArrayValues, "__empty");
  const listFilter = read<ListFilter | "none">("filter", LIST_FILTERS, "none");
  const openOverdueOnly = listFilter === "overdue";
  const [followUpFilter, setFollowUpFilter] = useState<"today" | "overdue" | "upcoming" | "unscheduled" | "__empty">("__empty");
  const [sortFilter, setSortFilter] = useState<SalesContactSort>("newest");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [myLeads, setMyLeads] = useState<boolean>(false);
  const [assignedToFilter, setAssignedToFilter] = useState<string>("__empty"); // __empty, __unassigned, or ID
  const [signupDateFrom, setSignupDateFrom] = useState<string>("");
  const [signupDateTo, setSignupDateTo] = useState<string>("");
  

  const [selectedContact, setSelectedContact] = useState<SalesContactView | null>(null);
  
  // Bulk Assign State
  const [selectedContactIds, setSelectedContactIds] = useState<Set<number>>(new Set());
  const [bulkAssignTo, setBulkAssignTo] = useState<string>("__empty");

  const { authState } = useAdminAuth();
  
  const { data: teamData } = useAdminSalesTeamQuery();
  const syncMutation = useSyncSalesContactsMutation();

  const assignedToNum = myLeads || assignedToFilter === "__empty" ? undefined : assignedToFilter === "__unassigned" ? undefined : parseInt(assignedToFilter, 10);
  
  const { data, isFetching, isError, error, refetch } = useAdminSalesContactsQuery({
    page,
    search:query,
    unassigned:!myLeads&&assignedToFilter==="__unassigned"||undefined,
    onboarding:onboarding==="__empty"?undefined:onboarding,
    stage: stageFilter === "__empty" ? undefined : stageFilter,
    source: sourceFilter === "__empty" ? undefined : sourceFilter,
    leadTag:leadTag==="__empty"?undefined:leadTag,
    followUpFilter: followUpFilter === "__empty" ? undefined : followUpFilter,
    sort: sortFilter,
    sortOrder,
    myLeads: myLeads ? "true" : "false",
    assignedTo: assignedToNum,
    signupDateFrom: signupDateFrom || undefined,
    signupDateTo: signupDateTo || undefined,
    openOverdue: openOverdueOnly || undefined,
  });
  useRefetchOnLinkArrival(stageFilter !== "__empty" || sourceFilter !== "__empty" || openOverdueOnly, isFetching, refetch);

  const bulkAssignMutation = useBulkAssignSalesContactsMutation();

  useEffect(() => {
    setPage(1);
    setSelectedContactIds(new Set());
  }, [onboarding,leadTag,query, stageFilter, sourceFilter, followUpFilter, sortFilter, sortOrder, myLeads, assignedToFilter, signupDateFrom, signupDateTo, openOverdueOnly]);
  useEffect(()=>{setSelectedContactIds(new Set())},[page]);
  useEffect(()=>{
    if(!data)return;
    if(page>Math.max(1,data.totalPages))setPage(Math.max(1,data.totalPages));
    setSelectedContactIds(prev=>{
      const valid=new Set(data.contacts.map(c=>c.id));
      return [...prev].every(id=>valid.has(id))?prev:new Set([...prev].filter(id=>valid.has(id)));
    });
  },[data,page]);
  const filterCount=[sourceFilter!=="__empty",leadTag!=="__empty",onboarding!=="__empty",followUpFilter!=="__empty",!myLeads&&assignedToFilter!=="__empty",!!signupDateFrom,!!signupDateTo,openOverdueOnly].filter(Boolean).length;
  const reset=()=>{
    setPage(1);setSearchTerm("");setQuery("");setLeadTag("__empty");setOnboarding("__empty");setAssignedToFilter("__empty");setFollowUpFilter("__empty");
    setSignupDateFrom("");setSignupDateTo("");setSortFilter("newest");setSortOrder("desc");
    write({stage:null,source:null,filter:null});
  };
  const quickDate=(value:"today"|"overdue")=>{
    setFollowUpFilter(followUpFilter===value?"__empty":value);
    write({filter:null});
  };

  const chooseSort = (sort: SalesContactSort) => {
    setSortFilter(sort);
    setSortOrder(defaultSortOrder(sort));
  };

  const headerSort = {
    sortBy: sortFilter === "newest" ? null : sortFilter,
    sortOrder,
    toggleSort: (column: HeaderSort) => {
      if (column === sortFilter) setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
      else chooseSort(column);
    },
  };

  const toggleContactSelection = (contactId: number) => {
    setSelectedContactIds(prev => {
      const next = new Set(prev);
      if (next.has(contactId)) next.delete(contactId);
      else next.add(contactId);
      return next;
    });
  };

  const toggleAllSelection = () => {
    if (!data) return;
    if (data.contacts.every(c=>selectedContactIds.has(c.id))) {
      setSelectedContactIds(new Set());
    } else {
      setSelectedContactIds(new Set(data.contacts.map(c => c.id)));
    }
  };

  const handleBulkAssign = () => {
    if (selectedContactIds.size === 0 || bulkAssignTo === "__empty") return;
    const assignedToAdminId = bulkAssignTo === "__unassigned" ? null : parseInt(bulkAssignTo, 10);
    
    bulkAssignMutation.mutate({ 
      contactIds: Array.from(selectedContactIds),
      assignedToAdminId
    }, {
      onSuccess: () => {
        setSelectedContactIds(new Set());
        setBulkAssignTo("__empty");
      }
    });
  };

  const renderStats = () => {
    if (isFetching && !data) {
      return (
        <div className={styles.statsArea}>
          <div className={styles.statsContainer}>
            {Array.from({ length: 8 }).map((_, i) => <StatCardSkeleton key={i} />)}
          </div>
        </div>
      );
    }

    if (!data) return null;

    const stats = [
      { label: "All leads", value: data.stats.total, colorClass: styles.statTotal },
      { label: "New", value: data.stats.new, colorClass: styles.statNew },
      { label: "Informed", value: data.stats.informed, colorClass: styles.statInformed },
      { label: "Follow up", value: data.stats.followUp, colorClass: styles.statFollowUp },
      { label: "Qualified", value: data.stats.qualified, colorClass: styles.statQualified },
      { label: "Converted", value: data.stats.converted, colorClass: styles.statConverted },
      { label: "Not interested", value: data.stats.notInterested, colorClass: styles.statNotInterested },
      { label: "Demo requests", value: data.stats.demoRequests, colorClass: styles.statDemoRequests },
    ];

    return (
      <div className={styles.statsArea}>
        <div className={styles.statsContainer}>
          {stats.map((stat, i) => (
            <button key={stat.label} type="button" className={styles.statCard}
              aria-pressed={i===7?sourceFilter==="demo_request":i===0?stageFilter==="__empty"&&sourceFilter==="__empty":stageFilter===STAGE_OPTIONS[i-1].value}
              onClick={()=>i===0?reset():i===7?write({source:sourceFilter==="demo_request"?null:"demo_request"}):write({stage:stageFilter===STAGE_OPTIONS[i-1].value?null:STAGE_OPTIONS[i-1].value})}>
              <div className={styles.statHeader}>
                <div className={`${styles.statDot} ${stat.colorClass}`} />
                <span className={styles.statLabel}>{stat.label}</span>
              </div>
              <span className={styles.statValue}>{stat.value.toLocaleString('en-IN')}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <Helmet>
        <title>Sales pipeline - Testkart Admin</title>
        <meta name="description" content="Teacher leads and demo requests." />
      </Helmet>
      
      <div className={styles.page}>
        <ConsolePageHeader title="Sales pipeline">
          <div className={styles.headerActions}>
            <div className={styles.filtersGroup}>
              <Button 
                variant={!myLeads ? "primary" : "outline"} 
                onClick={() => setMyLeads(false)}
                className={styles.toggleBtnLeft}
              >
                All leads
              </Button>
              <Button 
                variant={myLeads ? "primary" : "outline"} 
                onClick={() => setMyLeads(true)}
                className={styles.toggleBtnRight}
              >
                My leads
              </Button>
            </div>

            <Button 
              variant="outline" 
              className={styles.syncBtn}
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
            >
              <RefreshCw size={16} className={syncMutation.isPending ? styles.spinIcon : ""} />
              Sync leads
            </Button>
          </div>
        </ConsolePageHeader>

        <section className={styles.board} aria-label="Pipeline totals">
          <div className={styles.kicker}>Team totals</div>
          {renderStats()}
        </section>
        <div className={styles.tools}>
          <div className={styles.searchBox}>
            <Search size={16} aria-hidden="true"/>
            <Input type="search" aria-label="Search leads" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search name, academy, phone, email or ID"/>
          </div>
          <div className={styles.quick}>
            <button aria-pressed={followUpFilter==="today"} onClick={()=>quickDate("today")}>Due today</button>
            <button aria-pressed={followUpFilter==="overdue"||openOverdueOnly} onClick={()=>openOverdueOnly?write({filter:null}):quickDate("overdue")}>Overdue</button>
            <button aria-pressed={leadTag==="Hot lead"} onClick={()=>setLeadTag(leadTag==="Hot lead"?"__empty":"Hot lead")}>Hot leads</button>
          </div>
          <Button variant="outline" onClick={()=>setFiltersOpen(v=>!v)} aria-expanded={filtersOpen}><SlidersHorizontal size={15}/>Filters &amp; sort{filterCount?" ("+filterCount+")":""}</Button>
          <Button variant="outline" size="icon" aria-label="Refresh leads" title="Refresh leads" disabled={isFetching} onClick={()=>refetch()}><RotateCw size={16} className={isFetching?styles.spinIcon:""}/></Button>
        </div>
        {filtersOpen&&(
            <div className={styles.filterPanel}>
              <div className={styles.filterGrid}>
                <Select value={sourceFilter} onValueChange={(val) => write({ source: val === "__empty" ? null : val })}>
                  <SelectTrigger className={styles.filterTrigger}>
                    <SelectValue placeholder="All sources" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty">All sources</SelectItem>
                    <SelectItem value="demo_request">Demo requests</SelectItem>
                    <SelectItem value="signup">Signups</SelectItem>
                    <SelectItem value="contact">Contact &amp; teacher enquiries</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={leadTag} onValueChange={setLeadTag}>
                  <SelectTrigger aria-label="Enquiry type or onboarding answer" className={styles.filterTrigger}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty">All interests &amp; profiles</SelectItem>
                    {profileFilters.map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={onboarding} onValueChange={v=>setOnboarding(v as typeof onboarding)}>
                  <SelectTrigger aria-label="Onboarding status" className={styles.filterTrigger}><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty">Any onboarding status</SelectItem>
                    <SelectItem value="complete">Onboarded</SelectItem>
                    <SelectItem value="pending">Onboarding pending</SelectItem>
                    <SelectItem value="guest">Not signed up</SelectItem>
                  </SelectContent>
                </Select>
                {!myLeads && (
                  <Select value={assignedToFilter} onValueChange={setAssignedToFilter}>
                    <SelectTrigger className={styles.filterTrigger}>
                      <SelectValue placeholder="Anyone" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__empty">Anyone</SelectItem>
                      <SelectItem value="__unassigned">Unassigned</SelectItem>
                      {teamData?.team.map(member => (
                        <SelectItem key={member.id} value={member.id.toString()}>
                          {member.fullName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Select value={followUpFilter} onValueChange={(val) => setFollowUpFilter(val as any)}>
                  <SelectTrigger className={styles.filterTrigger}>
                    <SelectValue placeholder="Any follow-up" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty">Any follow-up</SelectItem>
                    <SelectItem value="today">Due today</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="unscheduled">Not scheduled</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={sortFilter} onValueChange={(val) => chooseSort(val as SalesContactSort)}>
                  <SelectTrigger className={styles.filterTrigger}>
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="name">Name</SelectItem>
                    <SelectItem value="stage">Stage</SelectItem>
                    <SelectItem value="follow_up_date">Follow-up date</SelectItem>
                    <SelectItem value="last_contacted">Last called</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className={styles.dateFilterGroup}>
                <span>Lead date</span>
                <Input
                  type="date"
                  value={signupDateFrom}
                  onChange={(e) => setSignupDateFrom(e.target.value)}
                  className={styles.dateFilterInput}
                  aria-label="Signed up from"
                />
                <span className={styles.dateFilterSeparator}>to</span>
                <Input
                  type="date"
                  value={signupDateTo}
                  onChange={(e) => setSignupDateTo(e.target.value)}
                  className={styles.dateFilterInput}
                  aria-label="Signed up to"
                />
              </div>
            </div>
        )}
        <div className={styles.resultInfo}>
          <strong aria-live="polite">{data?data.totalCount.toLocaleString("en-IN")+" matching leads":isFetching?"Loading leads…":"Leads"}</strong>
          {myLeads&&<span>My leads</span>}
          {stageFilter!=="__empty"&&<span>{STAGE_OPTIONS.find(s=>s.value===stageFilter)?.label}</span>}
          {sourceFilter!=="__empty"&&<span>{sourceFilter==="contact"?"Enquiries":sourceFilter==="signup"?"Signups":"Demos"}</span>}
          {leadTag!=="__empty"&&<span>{leadTag}</span>}
          {followUpFilter!=="__empty"&&<span>{followUpFilter}</span>}
          {onboarding!=="__empty"&&<span>Onboarding · {onboarding}</span>}
          {!myLeads&&assignedToFilter!=="__empty"&&<span>{teamData?.team.find(m=>String(m.id)===assignedToFilter)?.fullName||"Unassigned"}</span>}
          {(signupDateFrom||signupDateTo)&&<span>{signupDateFrom||"Start"} – {signupDateTo||"Today"}</span>}
          {(filterCount>0||stageFilter!=="__empty"||searchTerm||sortFilter!=="newest")&&<button onClick={reset}>Clear filters</button>}
        </div>

        {openOverdueOnly && (
          <ConsoleFilterNotice
            label="Open leads with an overdue follow-up"
            count={data?.totalCount}
            onClear={() => write({ filter: null })}
            clearLabel="Show all"
          />
        )}

        <AdminSalesList 
          data={data}
          isFetching={isFetching}
          isError={isError}
          error={error}
          teamData={teamData}
          selectedContactIds={selectedContactIds}
          toggleContactSelection={toggleContactSelection}
          toggleAllSelection={toggleAllSelection}
          setSelectedContact={setSelectedContact}
          searchTerm={searchTerm}
          sort={headerSort}
        />

        {data && data.totalPages > 1 && (
          <ConsoleListPagination
            page={data.currentPage}
            totalPages={data.totalPages}
            onPageChange={setPage}
          />
        )}

        {selectedContactIds.size > 0 && (
          <div className={styles.bulkActionBar}>
            <div className={styles.bulkActionContent}>
              <span className={styles.bulkCount}>{selectedContactIds.size} selected</span>
              
              <Select value={bulkAssignTo} onValueChange={setBulkAssignTo}>
                <SelectTrigger className={styles.bulkAssignTrigger}>
                  <SelectValue placeholder="Assign to" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__unassigned" className={styles.unassignedItem}>Unassigned</SelectItem>
                  {teamData?.team.map(member => (
                    <SelectItem key={member.id} value={member.id.toString()}>
                      {member.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Button 
                onClick={handleBulkAssign} 
                disabled={bulkAssignTo === "__empty" || bulkAssignMutation.isPending}
              >
                Assign
              </Button>
              
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => setSelectedContactIds(new Set())}
                className={styles.closeBulkBtn}
                aria-label="Clear selection"
              >
                <X size={16} />
              </Button>
            </div>
          </div>
        )}

        <TeacherProfileDialog
          teacher={selectedContact ? mapContactToTeacherView(selectedContact) : null}
          onClose={() => setSelectedContact(null)}
          hideAccountStatus
        />
      </div>
    </>
  );
};

export default AdminSalesPage;