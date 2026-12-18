import React, { useState } from "react";
import { toast } from "sonner";
import {
  SalesContactView,
  OutputType as SalesContactsOutput,
} from "../endpoints/admin/sales/contacts_GET.schema";
import { OutputType as SalesTeamOutput } from "../endpoints/admin/sales/team_GET.schema";
import { formatDemoCallSlot } from "../endpoints/demo-request/submit_POST.schema";
import { useUpdateSalesContactMutation } from "../helpers/useAdminSalesContacts";
import { SalesStage } from "../helpers/schema";
import type { SortOrder } from "../helpers/useTableSort";
import { buildWaplifyChatUrl, buildWhatsAppWebUrl } from "../helpers/waplifyChatUrl";
import { FaWhatsapp } from "react-icons/fa6";
import { SortableTh } from "./SortableTh";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { Checkbox } from "./Checkbox";
import { DatePicker } from "./DatePicker";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "./Tooltip";
import { ConsoleListEmpty } from "./ConsoleListEmpty";
import { SalesContactPanel } from "./SalesContactPanel";
import {
  UserX,
  AlertCircle,
  Eye,
  MessageSquare,
  Calendar as CalendarIcon,
  Phone,
  MessageCircle,
} from "lucide-react";
import {
  STAGE_OPTIONS,
  getStageColor,
  getFollowUpStatus,
  formatRelativeTime,
  getContactUrgency
} from "../helpers/adminSalesUtils";
import styles from "./AdminSalesList.module.css";
import {leadTitle,leadSignals,shortDevice} from "../helpers/salesLeadSummary";
import {followUpDay} from "../helpers/adminSalesUtils";

/* Shared by the loading and loaded tables so the columns do not jump. */
const TableColumns = () => (
  <colgroup>
    <col className={styles.colSelect} />
    <col />
    <col className={styles.colPhone} />
    <col className={styles.colStage} />
    <col className={styles.colFollowUp} />
    <col className={styles.colLastCalled} />
    <col className={styles.colActions} />
  </colgroup>
);

const StackSkeleton = ({ top, bottom }: { top: string; bottom: string }) => (
  <div className={styles.stack}>
    <Skeleton style={{ height: "0.875rem", width: top }} />
    <Skeleton style={{ height: "0.75rem", width: bottom }} />
  </div>
);

const ContactRowSkeleton = () => (
  <tr>
    <td className={styles.checkboxCell}><Skeleton style={{ height: "1.25rem", width: "1.25rem" }} /></td>
    <td><StackSkeleton top="55%" bottom="80%" /></td>
    <td><Skeleton style={{ height: "0.875rem", width: "5.25rem" }} /></td>
    <td><Skeleton style={{ height: "1.125rem", width: "4.5rem" }} /></td>
    <td><StackSkeleton top="7rem" bottom="70%" /></td>
    <td><StackSkeleton top="3rem" bottom="80%" /></td>
    <td><Skeleton style={{ height: "1.5rem", width: "5.5rem", marginLeft: "auto" }} /></td>
  </tr>
);

const ContactCardSkeleton = () => (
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

type SalesListSort = "name" | "stage" | "follow_up_date" | "last_contacted";

type AdminSalesListProps = {
  data: SalesContactsOutput | undefined;
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  teamData: SalesTeamOutput | undefined;
  selectedContactIds: Set<number>;
  toggleContactSelection: (id: number) => void;
  toggleAllSelection: () => void;
  setSelectedContact: (contact: SalesContactView) => void;
  searchTerm: string;
  sort: { sortBy: SalesListSort | null; sortOrder: SortOrder; toggleSort: (column: SalesListSort) => void };
};

export const AdminSalesList: React.FC<AdminSalesListProps> = ({
  data,
  isFetching,
  isError,
  error,
  teamData,
  selectedContactIds,
  toggleContactSelection,
  toggleAllSelection,
  setSelectedContact,
  searchTerm,
  sort,
}) => {
  const [openPanelContactId, setOpenPanelContactId] = useState<number | null>(null);
  const [panelAction, setPanelAction] = useState<'log_call' | 'info' | 'timeline' | 'note' | undefined>(undefined);

  const updateMutation = useUpdateSalesContactMutation();

  const handleStageChange = (contactId: number, newStage: SalesStage) => {
    updateMutation.mutate({ contactId, stage: newStage }, {
      onSuccess: () => {
        toast.success("Stage updated successfully");
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : "Failed to update stage");
      }
    });
  };

  const handleFollowUpChange = (contactId: number, date?: Date) => {
    updateMutation.mutate({ contactId, followUpDate: date ? followUpDay(date) : null }, {
      onSuccess: () => {
        toast.success("Follow-up date updated successfully");
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : "Failed to update follow-up date");
      }
    });
  };

  const openPanel = (contactId: number, action?: 'log_call' | 'info' | 'timeline' | 'note') => {
    setOpenPanelContactId(contactId);
    setPanelAction(action);
  };

  const closePanel = () => {
    setOpenPanelContactId(null);
    setPanelAction(undefined);
  };


  /* The column header and the card label already say "Follow-up", so the button shows only the date. */
  const renderFollowUpBadge = (contact: SalesContactView) => {
    const { label, status } = getFollowUpStatus(contact.followUpDate);
    const current = contact.followUpDate ? label : 'Schedule';

    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={`${styles.followUpBtn} ${styles[`followUp_${status}`]}`}
            aria-label={`Change follow-up date for ${contact.displayName}, currently ${current}`}
          >
            <CalendarIcon size={12} className={styles.calendarIcon} />
            <span className={styles.truncate}>{current}</span>
            {status === "overdue" && <Badge variant="destructive" className={styles.microBadge}>!</Badge>}
          </button>
        </PopoverTrigger>
        <PopoverContent className={styles.datePickerPopover} align="start" removeBackgroundAndPadding>
          <div style={{ padding: "var(--spacing-2)", display: "flex", flexDirection: "column", gap: "var(--spacing-2)" }}>
            <DatePicker 
              value={contact.followUpDate ? new Date(contact.followUpDate) : undefined}
              onChange={(d) => handleFollowUpChange(contact.id, d)}
              showTime={false}
            />
            {contact.followUpDate && (
               <Button 
                 variant="ghost" 
                 size="sm" 
                 onClick={() => handleFollowUpChange(contact.id, undefined)}
                 className={styles.clearDateBtn}
               >
                 Clear Date
               </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );
  };

  const renderStage = (contact: SalesContactView) => {
    const label = STAGE_OPTIONS.find(o => o.value === contact.stage)?.label || contact.stage;
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={styles.stageBadgeTrigger}
            aria-label={`Change stage for ${contact.displayName}, currently ${label}`}
          >
            <Badge variant={getStageColor(contact.stage)} className={styles.flag}>{label}</Badge>
          </button>
        </PopoverTrigger>
        <PopoverContent className={styles.stagePopoverContent} align="start">
          {STAGE_OPTIONS.map(opt => (
            <button type="button" 
              key={opt.value} 
              className={styles.stageOption} 
              onClick={() => handleStageChange(contact.id, opt.value)}
            >
              <Badge variant={getStageColor(opt.value)} className={styles.fullWidthBadge}>{opt.label}</Badge>
            </button>
          ))}
        </PopoverContent>
      </Popover>
    );
  };

  const renderPhone = (contact: SalesContactView) =>
    contact.mobileNumber ? (
      <div className={styles.phoneLine}>
        <a href={`tel:+91${contact.mobileNumber}`} className={styles.phoneLink}>{contact.mobileNumber}</a>
        {buildWaplifyChatUrl(contact.mobileNumber) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <a
                href={buildWaplifyChatUrl(contact.mobileNumber)!}
                target="_blank"
                rel="noreferrer"
                className={`${styles.iconLink} ${styles.waLink}`}
                aria-label={`Open ${contact.displayName} in Waplify`}
              >
                <MessageCircle />
              </a>
            </TooltipTrigger>
            <TooltipContent>Open in Waplify</TooltipContent>
          </Tooltip>
        )}
        {buildWhatsAppWebUrl(contact.mobileNumber) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <a href={buildWhatsAppWebUrl(contact.mobileNumber)!} target="_blank" rel="noopener noreferrer"
                className={`${styles.iconLink} ${styles.waLink}`}
                aria-label={`Open ${contact.displayName} in WhatsApp Web`}>
                <FaWhatsapp aria-hidden="true" />
              </a>
            </TooltipTrigger>
            <TooltipContent>WhatsApp Web · uses your signed-in number</TooltipContent>
          </Tooltip>
        )}
      </div>
    ) : (
      contact.email ? <a className={styles.secondaryLine} href={"mailto:"+contact.email}>{contact.email}</a> : <span className={styles.emptyLine}>No phone</span>
    );

  const renderIdentity = (c:SalesContactView) => (
    <button className={styles.openLead} onClick={()=>openPanel(c.id)} title={c.displayName+" · "+(c.email||"Open lead")}>
      <span className={styles.truncate}>{leadTitle(c)}</span>
      <span title={!c.userId?"Not signed up":c.onboardingCompleted?"Onboarding complete":"Onboarding pending"} className={styles.statusDot} data-status={!c.userId?"guest":c.onboardingCompleted?"done":"pending"}>
        {!c.userId?"Guest":c.onboardingCompleted?"Onboarded":"Pending"}
      </span>
    </button>
  );

  const renderMeta=(c:SalesContactView)=>{
    const tags=leadSignals(c);
    const summary=[c.currentOccupation,c.studentRange && (c.studentRange==="Just getting started"?c.studentRange:c.studentRange+" students"),c.launchTimeline].filter(Boolean).join(" · ");
    return <button className={styles.interests} onClick={()=>openPanel(c.id,"info")} title={[tags.join(", "),summary,c.deviceSummary].filter(Boolean).join("\n")}>
      <span className={styles.signalRow}>
        <span className={styles.signal} data-hot={tags[0]==="Hot lead"}>{tags[0]||(c.userId?"Signup":"Enquiry")}</span>
        {tags.length>1&&<span className={styles.more}>+{tags.length-1}</span>}
      </span>
      <span className={styles.secondaryLine}>{summary||c.leadExpertise||c.academyName||c.signupSource||"View details"}</span>
      {c.deviceSummary&&<span className={styles.secondaryLine}>{shortDevice(c.deviceSummary)}</span>}
    </button>
  };

  const renderLastCalled=(c:SalesContactView)=>(
    <button className={styles.history} onClick={()=>openPanel(c.id,"timeline")} title={c.notes[0]?.note||"Open history"}>
      <span className={styles.secondaryLine}>{c.lastContactedAt?"Called "+formatRelativeTime(c.lastContactedAt):"No calls logged"}</span>
      {c.notes[0]?<>
        <span className={styles.valueLine}>{c.notes[0].note.replace(/\s+/g," ")}</span>
        <span className={styles.secondaryLine}>{c.notes[0].createdBy} · {formatRelativeTime(c.notes[0].createdAt)}</span>
      </>:<span className={styles.secondaryLine}>No notes yet</span>}
    </button>
  );
  const renderOwner=(c:SalesContactView)=><button className={styles.owner} title="Change owner" onClick={()=>openPanel(c.id)}>{c.assignedToAdminName||"Assign owner"}</button>;
  const renderArrival=(c:SalesContactView)=>{
    const signed=c.signedUpAt||c.importedAt;
    const enquiry=c.lastEnquiryAt&&(!signed||new Date(c.lastEnquiryAt)>new Date(signed));
    const at=enquiry?c.lastEnquiryAt:signed;
    return at?<span className={styles.secondaryLine} title={new Date(at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}>
      {enquiry?"Enquiry":c.userId?"Joined":"Added"} {formatRelativeTime(at)}
    </span>:null;
  };
  const renderActions = (contact: SalesContactView) => {
    const noteCount = contact.notes?.length || 0;
    return (
      <div className={styles.rowActions}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-md"
              className={styles.iconButton}
              aria-label={`Log call with ${contact.displayName}`}
              onClick={() => openPanel(contact.id, 'log_call')}
            >
              <Phone />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Log call</TooltipContent>
        </Tooltip>
        {contact.userId !== null && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-md"
                className={styles.iconButton}
                aria-label={`View profile of ${contact.displayName}`}
                onClick={() => setSelectedContact(contact)}
              >
                <Eye />
              </Button>
            </TooltipTrigger>
            <TooltipContent>View profile</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-md"
              className={styles.iconButton}
              aria-label={`Add note for ${contact.displayName}`}
              onClick={() => openPanel(contact.id,"note")}
            >
              <span className={styles.noteIcon}>
                <MessageSquare />
                {noteCount > 0 && <span className={styles.noteIndicator} />}
              </span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Add note</TooltipContent>
        </Tooltip>
      </div>
    );
  };

  const renderContent = () => {
    if (isFetching && !data) {
      return (
        <>
          <div className={styles.tableContainer}>
            <table className={styles.table}>
              <TableColumns />
              <tbody>
                {Array.from({ length: 10 }).map((_, i) => <ContactRowSkeleton key={i} />)}
              </tbody>
            </table>
          </div>
          <div className={styles.cardsContainer}>
            {Array.from({ length: 4 }).map((_, i) => <ContactCardSkeleton key={i} />)}
          </div>
        </>
      );
    }

    if (isError) {
      return (
        <ConsoleListEmpty
          tone="error"
          icon={<AlertCircle size={24} />}
          title="Error loading contacts"
          description={error instanceof Error ? error.message : "An unexpected error occurred."}
        />
      );
    }

    if (!data || data.contacts.length === 0) {
      return (
        <ConsoleListEmpty
          icon={<UserX size={24} />}
          title="No contacts found"
          description={searchTerm ? `No contacts match your search for "${searchTerm}".` : "There are no contacts in the pipeline yet."}
        />
      );
    }

    const allSelected=data.contacts.every(c=>selectedContactIds.has(c.id));
    const isIndeterminate=!allSelected&&data.contacts.some(c=>selectedContactIds.has(c.id));

    return (
      <>
        <div className={styles.tableContainer}>
          <table className={styles.table}>
            <TableColumns />
            <thead>
              <tr>
                <th className={styles.checkboxCell}>
                  <Checkbox 
                    checked={allSelected} 
                    onChange={toggleAllSelection} 
                    aria-label="Select all contacts"
                    ref={input => {
                      if (input) input.indeterminate = isIndeterminate;
                    }}
                  />
                </th>
                <SortableTh column="name" sort={sort}>Lead</SortableTh>
                <th>Interests</th>
                <SortableTh column="stage" sort={sort}>Stage</SortableTh>
                <SortableTh column="follow_up_date" sort={sort}>Follow-up</SortableTh>
                <SortableTh column="last_contacted" sort={sort}>Last call &amp; note</SortableTh>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.contacts.map((contact: SalesContactView) => {
                const urgency = getContactUrgency(contact);
                const askedFor = contact.preferredCallDate && contact.preferredCallSlot
                  ? `${formatDemoCallSlot(contact.preferredCallDate, contact.preferredCallSlot)}`
                  : null;

                return (
                  <tr key={contact.id} data-picked={selectedContactIds.has(contact.id)}>
                    <td className={`${styles.checkboxCell} ${styles[`urgency_${urgency}`]}`}>
                      <Checkbox 
                        checked={selectedContactIds.has(contact.id)}
                        onChange={() => toggleContactSelection(contact.id)}
                        aria-label={`Select ${contact.displayName}`}
                      />
                    </td>
                    <td>
                      <div className={styles.stack}>
                        {renderIdentity(contact)}
                        {renderPhone(contact)}
                        {renderArrival(contact)}
                      </div>
                    </td>
                    <td>{renderMeta(contact)}</td>
                    <td><div className={styles.stack}>{renderStage(contact)}{renderOwner(contact)}</div></td>
                    <td>
                      <div className={styles.stack}>
                        {renderFollowUpBadge(contact)}
                        {askedFor && (
                          <span className={styles.secondaryLine} title={askedFor}>{askedFor}</span>
                        )}
                      </div>
                    </td>
                    <td>{renderLastCalled(contact)}</td>
                    <td>{renderActions(contact)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={styles.cardsContainer}>
          <label className={styles.selectPage}><Checkbox checked={allSelected} onChange={toggleAllSelection} ref={el=>{if(el)el.indeterminate=isIndeterminate;}}/> Select page</label>
          {data.contacts.map((contact: SalesContactView) => {
            const urgency = getContactUrgency(contact);

            return (
              <article data-picked={selectedContactIds.has(contact.id)} key={contact.id} className={`${styles.card} ${styles[`urgency_${urgency}`]}`}>
                <div className={styles.cardHeader}>
                  <div className={styles.cardIdentity}>
                    <Checkbox 
                      checked={selectedContactIds.has(contact.id)}
                      onChange={() => toggleContactSelection(contact.id)}
                      aria-label={`Select ${contact.displayName}`}
                    />
                    <div className={styles.stack}>
                      {renderIdentity(contact)}
                      {renderArrival(contact)}
                    </div>
                  </div>
                  {renderActions(contact)}
                </div>
                {renderMeta(contact)}
                <dl className={styles.cardStats}>
                  <div className={styles.cardStat}><dt>Phone</dt><dd>{renderPhone(contact)}</dd></div>
                  <div className={styles.cardStat}><dt>Stage &amp; owner</dt><dd className={styles.stack}>{renderStage(contact)}{renderOwner(contact)}</dd></div>
                  <div className={styles.cardStat}><dt>Follow-up</dt><dd>{renderFollowUpBadge(contact)}</dd></div>
                  {contact.preferredCallDate && contact.preferredCallSlot && (
                    <div className={styles.cardStat}>
                      <dt>Lead asked for</dt>
                      <dd>{formatDemoCallSlot(contact.preferredCallDate, contact.preferredCallSlot)}</dd>
                    </div>
                  )}
                </dl>
                {renderLastCalled(contact)}
              </article>
            );
          })}
        </div>
      </>
    );
  };


  return (
    <>
      <div className={styles.results}>{renderContent()}</div>

      {/* Outside .results: the panel is position: fixed and must not sit inside a container. */}
      {openPanelContactId!==null && (
        <SalesContactPanel 
          contactId={openPanelContactId}
          deviceLabel={data?.contacts.find(c=>c.id===openPanelContactId)?.deviceSummary}
          onClose={closePanel}
          teamData={teamData}
          initialAction={panelAction}
        />
      )}
    </>
  );
};
