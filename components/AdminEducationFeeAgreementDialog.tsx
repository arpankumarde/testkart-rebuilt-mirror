import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog } from "./Dialog";
import { ConsoleDialogContent, ConsoleDialogHeader, ConsoleDialogBody, ConsoleDialogFooter } from "./ConsoleDialog";
import { Input } from "./Input";
import { Button } from "./Button";
import { Textarea } from "./Textarea";
import { useDebounce } from "../helpers/useDebounce";
import { getSearchTeachers } from "../endpoints/admin/subscriptions/search-teachers_GET.schema";
import { getEducationFeeAgreement, type OutputType } from "../endpoints/admin/subscriptions/education-fee-agreement_GET.schema";
import { postEducationFeeAgreement, schema } from "../endpoints/admin/subscriptions/education-fee-agreement_POST.schema";
import { istCalendarDate, type AgreementExpiryMode } from "../helpers/educationAgreementExpiry";
import { formatIstDateTime } from "../helpers/accountStatus";

export type AgreementTeacher = { id: number; name: string; recordedMarketplace?: number; rateSource?: string; trialNote?: string };
function AgreementForm({ teacher, initial, close }: { teacher: AgreementTeacher; initial: OutputType; close: () => void }) {
  const [marketplace, setMarketplace] = useState(initial.marketplace?.toString() ?? "");
  const [website, setWebsite] = useState(initial.websiteApp?.toString() ?? "");
  const [websiteApproved, setWebsiteApproved] = useState(initial.websiteApproved ?? false);
  const [appApproved, setAppApproved] = useState(initial.appApproved ?? false);
  const [note, setNote] = useState(initial.note);
  const [expiryMode, setExpiryMode] = useState<AgreementExpiryMode>(initial.expiryMode ?? "none");
  const [endDate, setEndDate] = useState(initial.expiryMode === "date" && initial.expiresAt ? istCalendarDate(new Date(initial.expiresAt.getTime() - 1)) : "");
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: postEducationFeeAgreement, onSuccess: () => {
    client.invalidateQueries({ queryKey: ["admin", "subscription-rate-overview"] });
    client.invalidateQueries({ queryKey: ["admin", "education-fee-agreement"] });
    client.invalidateQueries({ queryKey: ["admin", "teacher-account-overview", teacher.id] });
    toast.success("Fee agreement recorded");
    close();
  }, onError: (error: Error) => toast.error(error.message) });
  const payload = schema.safeParse({ teacherId: teacher.id, marketplace: marketplace.trim() === "" ? null : Number(marketplace),
    websiteApp: website.trim() === "" ? null : Number(website), websiteApproved, appApproved, note, expiryMode, endDate: expiryMode === "date" ? endDate : null,
    subscriptionId: expiryMode === "subscription" ? initial.currentSubscription?.id ?? null : null,
    subscriptionEndsAt: expiryMode === "subscription" ? initial.currentSubscription?.endDate.toISOString() ?? null : null });
  const missingSubscription = expiryMode === "subscription" && !initial.currentSubscription;
  return <form onSubmit={e => { e.preventDefault(); if (payload.success && !missingSubscription && !mutation.isPending) mutation.mutate(payload.data); }}>
    <ConsoleDialogBody>
      <div style={{ display: "grid", gap: "1rem" }}>
        <strong>{teacher.name} · #{teacher.id}</strong>
        {teacher.recordedMarketplace != null && <p style={{ margin: 0 }}>Current base fee: <strong>{teacher.recordedMarketplace}%</strong>{teacher.rateSource ? " (" + teacher.rateSource + ")" : ""}. The agreed rate replaces this fee for eligible new educational sales until the agreement expires.</p>}
        {teacher.trialNote && <small>Previous trial note: {teacher.trialNote}</small>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" }}>
        <label>Marketplace agreement (%)
          <Input type="number" min={0} max={100} step="0.01" value={marketplace} onChange={e => setMarketplace(e.target.value)} placeholder="Not specified" />
        </label>
        <label>Website & app agreement (%)
          <Input type="number" min={0} max={100} step="0.01" value={website} onChange={e => setWebsite(e.target.value)} placeholder="Not specified" />
        </label>
        </div>
        <fieldset style={{ border: "1px solid var(--border)", borderRadius: "0.5rem", padding: "0.75rem", display: "grid", gap: "0.5rem" }}>
          <legend>Branded channel approval</legend>
          <label><input type="checkbox" checked={websiteApproved} onChange={e => setWebsiteApproved(e.target.checked)} /> Approve branded website</label>
          <label><input type="checkbox" checked={appApproved} onChange={e => setAppApproved(e.target.checked)} /> Approve branded mobile app</label>
          <small>Record approval independently of the subscription. This does not automatically activate or provision a website or app. Existing plan benefits are unchanged.</small>
        </fieldset>
        <label>Agreement duration
          <select style={{ display: "block", width: "100%", padding: "0.65rem", marginTop: "0.35rem", border: "1px solid var(--border)", borderRadius: "0.5rem", background: "var(--background)", color: "var(--foreground)" }}
            value={expiryMode} onChange={e => setExpiryMode(e.target.value as AgreementExpiryMode)}>
            <option value="none">No expiry</option>
            <option value="date">Until a specific end date</option>
            <option value="subscription" disabled={!initial.currentSubscription}>Until current paid plan ends{initial.currentSubscription ? " (" + initial.currentSubscription.name + ")" : " — no active paid plan"}</option>
          </select>
        </label>
        {expiryMode === "date" && <label>Agreement end date (IST)
          <Input type="date" min={istCalendarDate(new Date())} value={endDate} required onChange={e => setEndDate(e.target.value)} />
          <small>Valid through the selected day in India.</small>
        </label>}
        {expiryMode === "subscription" && initial.currentSubscription && <p style={{ margin: 0 }}>Current {initial.currentSubscription.name} term ends <strong>{formatIstDateTime(initial.currentSubscription.endDate)}</strong>. The agreement is documented for this term only, not future renewals.</p>}
        {missingSubscription && <p role="alert">No active paid plan. Choose another duration.</p>}
        {initial.status === "expired" && <p>The previous agreement has expired. Save updated terms to record a new agreement.</p>}
        <label>Internal note
          <Textarea value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="Agreement terms or reference" />
        </label>
        <small>Leave a rate blank to use the existing rate. Zero is valid. Terms take effect when saved; existing orders keep their original fee. Clear both rates and approvals to remove the custom terms.</small>
        {!payload.success && <p role="alert">{payload.error.issues[0]?.message ?? "Check the agreement details."}</p>}
      </div>
    </ConsoleDialogBody>
    <ConsoleDialogFooter>
      <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>Cancel</Button>
      <Button type="submit" disabled={!payload.success || missingSubscription || mutation.isPending}>{mutation.isPending ? "Saving…" : "Save agreement"}</Button>
    </ConsoleDialogFooter>
  </form>;
}
export function AdminEducationFeeAgreementDialog({ open, onOpenChange, teacher }: { open: boolean; onOpenChange: (open: boolean) => void; teacher?: AgreementTeacher }) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <ConsoleDialogContent size="lg">
      <ConsoleDialogHeader title={teacher ? "Edit fee agreement" : "Set custom fee"} description="One marketplace rate for eligible courses, study notes, regular test series, educational bundles and live lessons. Competition payments are excluded. Website & app rates are recorded separately. Existing orders retain their original rate." />
      {open && <AgreementPicker key={teacher?.id ?? "new"} teacher={teacher} close={() => onOpenChange(false)} />}
    </ConsoleDialogContent>
  </Dialog>;
}
function AgreementPicker({ teacher, close }: { teacher?: AgreementTeacher; close: () => void }) {
  const [selected, setSelected] = useState(teacher);
  const [search, setSearch] = useState("");
  const q = useDebounce(search.trim(), 300);
  const results = useQuery({ queryKey: ["admin", "education-fee-teacher-search", q],
    queryFn: ({ signal }) => getSearchTeachers({ q }, { signal }), enabled: !selected && q.length >= 2 });
  const agreement = useQuery({ queryKey: ["admin", "education-fee-agreement", selected?.id],
    queryFn: ({ signal }) => getEducationFeeAgreement(selected!.id, { signal }), enabled: !!selected, staleTime: 0,
    refetchOnWindowFocus: false, refetchOnReconnect: false });
  if (selected) return <>
    {!teacher && <ConsoleDialogBody><Button variant="outline" onClick={() => setSelected(undefined)}>Choose a different teacher</Button></ConsoleDialogBody>}
    {agreement.isPending || agreement.isFetching ? <ConsoleDialogBody>Loading agreement…</ConsoleDialogBody> :
      agreement.isError ? <ConsoleDialogBody><p role="alert">{agreement.error.message}</p><Button onClick={() => agreement.refetch()}>Retry</Button></ConsoleDialogBody> :
      <AgreementForm key={selected.id} teacher={selected} initial={agreement.data} close={close} />}
  </>;
  return <ConsoleDialogBody>
    <Input aria-label="Search teacher" placeholder="Search any teacher by name or email" value={search} maxLength={100} onChange={e => setSearch(e.target.value)} />
    {q.length >= 2 && (results.isFetching ? <p>Searching…</p> : results.isError ? <p>Search failed. Please try again.</p> :
      <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.75rem", maxHeight: "18rem", overflowY: "auto" }}>
        {results.data?.teachers.map(t => <Button key={t.id} variant="outline" onClick={() => setSelected({ id: t.id, name: t.displayName })}>
          {t.displayName} · #{t.id}{t.email ? " · " + t.email : ""}
        </Button>)}
        {results.data?.teachers.length === 0 && <p>No matching teachers.</p>}
      </div>)}
  </ConsoleDialogBody>;
}