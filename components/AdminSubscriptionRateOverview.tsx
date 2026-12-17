import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "./Button";
import { Input } from "./Input";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { getAdminRateOverview } from "../endpoints/admin/subscriptions/rate-overview_GET.schema";
import { formatIstDateTime } from "../helpers/accountStatus";
import { AdminEducationFeeAgreementDialog, type AgreementTeacher } from "./AdminEducationFeeAgreementDialog";
import { istCalendarDate } from "../helpers/educationAgreementExpiry";
import type { RateOverviewRow } from "../endpoints/admin/subscriptions/rate-overview_GET.schema";
import styles from "./AdminSubscriptionRateOverview.module.css";

const percent = (rate: number | null | undefined) => rate == null ? "—" : rate + "%";
const agreementDate = (agreement: NonNullable<RateOverviewRow["agreement"]>) => agreement.expiryMode === "none" ? "No expiry" :
  !agreement.expiresAt ? "—" : agreement.expiryMode === "subscription" ? "Term ends " + formatIstDateTime(agreement.expiresAt) :
  "Through " + istCalendarDate(new Date(agreement.expiresAt.getTime() - 1));

export function AdminSubscriptionRateOverview() {
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AgreementTeacher>();
  useEffect(() => { const timer = setTimeout(() => { setSubmitted(search.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);
  const query = useQuery({ queryKey: ["admin", "subscription-rate-overview", submitted, page],
    queryFn: ({ signal }) => getAdminRateOverview({ search: submitted, page }, { signal }), staleTime: 60_000 });
  return <section className={styles.panel} aria-label="Current subscription fees">
    <div className={styles.heading}><div><h2>Teacher fee overview</h2><p>Paid subscribers and teachers with custom fees.</p></div>
      <Input aria-label="Search teacher or academy" placeholder="Search teacher or academy" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} /></div>
    <p className={styles.notice}>The custom marketplace rate covers eligible educational catalogue sales and sponsorships; competition-related rates are unchanged. Website & app agreements are reference only.</p>
    {query.isPending ? <Skeleton style={{ height: "12rem", width: "100%" }} /> : query.isError ? <div><p>Could not load the fee overview.</p><Button variant="outline" onClick={() => query.refetch()}>Try again</Button></div> : <>
      <div className={styles.scroll}><table className={styles.table}>
        <thead><tr><th scope="col">Teacher</th><th scope="col">Plan</th><th scope="col">Marketplace fee</th><th scope="col">Website & app fee</th><th scope="col">Agreement validity</th><th scope="col" aria-label="Action"></th></tr></thead>
        <tbody>{query.data.rows.map(r => {
          const agreement = r.agreement && (r.agreement.marketplace != null || r.agreement.websiteApp != null || r.agreement.websiteApproved || r.agreement.appApproved) ? r.agreement : null;
          const activeRate = agreement?.status === "active" ? agreement.marketplace : null;
          return <tr key={r.teacherId}>
            <td data-label="Teacher" className={styles.identity}><strong>{r.name}</strong><small>#{r.teacherId}</small></td>
            <td data-label="Plan"><strong>{r.plan}</strong>{r.isTrial ? <small><Badge variant="secondary">Active trial</Badge></small> : r.catalogVersion === 1 ? <small>Legacy plan</small> : null}
              {r.endDate && <small>Ends {formatIstDateTime(r.endDate)}</small>}</td>
            <td data-label="Marketplace fee"><strong className={styles.rate}>{percent(activeRate ?? r.rates.effective)}</strong>
              {activeRate != null && <small>Custom agreement · base {percent(r.rates.effective)}</small>}
              <small>{r.rates.source === "Standard" ? "Standard rate" : r.rates.source + " · standard " + percent(r.rates.standard)}</small>
              {agreement?.marketplace != null && agreement.status === "expired" && <small className={styles.agreementRate}>Expired agreement: <b>{percent(agreement.marketplace)}</b></small>}
            </td>
            <td data-label="Website & app fee"><strong className={styles.rate}>{percent(r.rates.brandedCatalogueRate)}</strong>
              {r.rates.brandedCatalogueRate != null && <small>Catalogue rate</small>}
              {agreement?.websiteApp != null && <small className={styles.agreementRate}>Agreement (reference): <b>{percent(agreement.websiteApp)}</b></small>}
              {agreement?.websiteApproved && <small>{agreement.status === "active" ? "Website approved" : "Website approval expired"}</small>}
              {agreement?.appApproved && <small>{agreement.status === "active" ? "App approved" : "App approval expired"}</small>}
            </td>
            <td data-label="Agreement validity">{agreement ? <><Badge variant={agreement.status === "expired" ? "outline" : "secondary"}>{agreement.status === "expired" ? "Expired" : "Active record"}</Badge>
              {agreement.createdAt && <small>From {formatIstDateTime(agreement.createdAt)}</small>}<small>{agreementDate(agreement)}</small></> : <span className={styles.muted}>—</span>}</td>
            <td data-label="" className={styles.action}><Button type="button" variant="outline" size="sm" onClick={() => setEditing({ id: r.teacherId, name: r.name, recordedMarketplace: r.rates.effective, rateSource: r.rates.source, trialNote: r.trialNote ?? undefined })}>Edit agreement</Button></td>
          </tr>;
        })}</tbody></table>
        {query.data.rows.length === 0 && <p className={styles.empty}>No matching teachers with subscriptions, active trials or custom terms.</p>}
      </div>
      <div className={styles.pager}><Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!query.data.hasNext} onClick={() => setPage(p => p + 1)}>Next</Button></div>
    </>}
    <AdminEducationFeeAgreementDialog teacher={editing} open={!!editing} onOpenChange={open => { if (!open) setEditing(undefined); }} />
  </section>;
}