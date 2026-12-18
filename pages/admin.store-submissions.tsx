import React, { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertCircle, Inbox } from "lucide-react";
import { Helmet } from "react-helmet";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/Button";
import { ConsoleListEmpty } from "../components/ConsoleListEmpty";
import { ConsoleListPagination } from "../components/ConsoleListPagination";
import { ConsoleListToolbar } from "../components/ConsoleListToolbar";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { StoreSubmissionSheet } from "../components/StoreSubmissionSheet";
import { StoreSubmissionsList } from "../components/StoreSubmissionsList";
import {
  getAdminStoreSubmissions,
  SUBMISSION_KINDS,
  SUBMISSIONS_PAGE_SIZE,
  type StoreSubmission,
} from "../endpoints/admin/store-submissions/list_GET.schema";
import styles from "./admin.store-submissions.module.css";

const TABS = [
  { value: "all", label: "All" },
  { value: "form", label: "Form responses" },
  { value: "event", label: "Event registrations" },
  { value: "message", label: "Contact messages" },
];

export default function AdminStoreSubmissions() {
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<StoreSubmission | null>(null);
  const kind = SUBMISSION_KINDS.find((value) => value === params.get("kind")) ?? null;
  const search = (params.get("search") ?? "").slice(0, 100);
  const page = Math.max(1, parseInt(params.get("page") ?? "1", 10) || 1);

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["adminStoreSubmissions", kind, search, page],
    queryFn: () => getAdminStoreSubmissions({ kind, search, page }),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const change = (key: string, value: string) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });

  const filtered = !!kind || !!search;
  const totalPages = Math.ceil((data?.total ?? 0) / SUBMISSIONS_PAGE_SIZE);

  return (
    <>
      <Helmet>
        <title>Website submissions - Testkart Admin</title>
      </Helmet>
      <div className={styles.page}>
        <ConsolePageHeader
          title="Website submissions"
          description="Sent through teachers' websites, with the device and source behind each one. Teachers do not see those details."
        />
        <ConsoleListToolbar
          tabs={TABS}
          value={kind ?? "all"}
          onValueChange={(value) => change("kind", value === "all" ? "" : value)}
          tabsLabel="Submission type"
          search={{
            value: search,
            onChange: (value) => change("search", value.trim().slice(0, 100)),
            placeholder: "Name, contact, website or IP",
            label: "Search submissions",
          }}
        />
        {error && !isFetching ? (
          <ConsoleListEmpty tone="error" icon={<AlertCircle size={24} />} title="Could not load the submissions" description={error.message}>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </ConsoleListEmpty>
        ) : data && data.rows.length === 0 ? (
          <ConsoleListEmpty
            icon={<Inbox size={24} />}
            title={filtered || page > 1 ? "Nothing matches" : "No submissions yet"}
            description={
              filtered || page > 1
                ? "Try another search or type."
                : "Form responses, event registrations and contact messages from teachers' websites arrive here."
            }
          >
            {(filtered || page > 1) && (
              <Button variant="outline" onClick={() => setParams({})}>Show all submissions</Button>
            )}
          </ConsoleListEmpty>
        ) : (
          <StoreSubmissionsList rows={data?.rows} onOpen={setSelected} />
        )}
        {totalPages > 1 && (
          <ConsoleListPagination page={page} totalPages={totalPages} onPageChange={(next) => change("page", String(next))} />
        )}
      </div>
      <StoreSubmissionSheet submission={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </>
  );
}