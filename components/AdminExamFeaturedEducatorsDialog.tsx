import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, RotateCcw, RotateCw, Search, Users, X } from "lucide-react";
import { Dialog } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogFooter, ConsoleDialogHeader } from "./ConsoleDialog";
import { Button } from "./Button";
import { Input } from "./Input";
import { Checkbox } from "./Checkbox";
import { Skeleton } from "./Skeleton";
import {
  useAdminExamFeaturedEducatorsQuery,
  useSaveExamFeaturedEducatorsMutation,
} from "../helpers/useAdminExamFeaturedEducators";
import { educatorPhotoUrl } from "../helpers/educatorPhoto";
import { formatStatCount } from "../helpers/teacherProfileStats";
import { parseErrorMessage } from "../helpers/parseErrorMessage";
import type { ExamEducator } from "../endpoints/exams/educators_GET.schema";
import styles from "./AdminExamFeaturedEducatorsDialog.module.css";

const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((id, i) => id === b[i]);

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

const plural = (n: number, one: string, many: string) => `${formatStatCount(n)} ${n === 1 ? one : many}`;

const Avatar = ({ educator }: { educator: ExamEducator }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className={styles.avatar} aria-hidden="true">
      {educator.avatarUrl && !failed ? (
        <img
          src={educatorPhotoUrl(educator.avatarUrl, 96)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        initialsOf(educator.displayName)
      )}
    </span>
  );
};

const EducatorText = ({ educator }: { educator: ExamEducator }) => (
  <span className={styles.text}>
    <span className={styles.nameRow}>
      <span className={styles.name}>{educator.displayName}</span>
      <span className={`${styles.status} ${educator.isVerified ? styles.statusVerified : ""}`}>
        {educator.isVerified ? "Verified" : "Not verified"}
      </span>
    </span>
    <span className={styles.meta}>
      <span>{educator.specialization ?? "No subject set"}</span>
      <span>{plural(educator.followerCount, "follower", "followers")}</span>
      <span>{plural(educator.resourceCount, "resource", "resources")}</span>
    </span>
  </span>
);

interface AdminExamFeaturedEducatorsDialogProps {
  exam: { id: number; examName: string } | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Exam content > Manage educators: pick up to five educators with content in
 * an exam for its Discover educators section, in display order. With nothing
 * picked the exam page ranks its own top five, verified teachers first
 * (helpers/fetchExamEducatorsServer).
 */
export const AdminExamFeaturedEducatorsDialog = ({ exam, onOpenChange }: AdminExamFeaturedEducatorsDialogProps) => {
  const examId = exam?.id ?? null;
  const { data, isPending, refetch, isRefetching } = useAdminExamFeaturedEducatorsQuery(examId);
  const save = useSaveExamFeaturedEducatorsMutation();
  const [draft, setDraft] = useState<number[] | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setDraft(null);
    setSearch("");
  }, [examId]);

  const byId = useMemo(() => new Map((data?.candidates ?? []).map((c) => [c.id, c])), [data]);
  const savedIds = data?.selectedIds ?? [];
  const selected = draft ?? savedIds.filter((id) => byId.has(id));
  const max = data?.maxSelected ?? 5;
  const isManual = savedIds.length > 0;
  const dirty = !!data && !sameIds(selected, savedIds);
  const autoTop = (data?.candidates ?? []).slice(0, max);
  const autoTopIds = new Set(autoTop.map((c) => c.id));
  const examName = data?.exam.examName ?? exam?.examName ?? "";

  const visibleCandidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = data?.candidates ?? [];
    if (!term) return list;
    return list.filter(
      (c) =>
        c.displayName.toLowerCase().includes(term) ||
        c.slug.toLowerCase().includes(term) ||
        (c.specialization ?? "").toLowerCase().includes(term)
    );
  }, [data, search]);

  const toggle = (id: number) => {
    if (selected.includes(id)) setDraft(selected.filter((x) => x !== id));
    else if (selected.length < max) setDraft([...selected, id]);
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= selected.length) return;
    const next = [...selected];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft(next);
  };

  const persist = (teacherIds: number[]) => {
    if (examId === null) return;
    save.mutate(
      { examId, teacherIds },
      {
        onSuccess: (result) => {
          toast.success(
            result.selection === "manual"
              ? `Saved. The ${examName} page shows ${plural(result.selectedIds.length, "picked educator", "picked educators")}.`
              : `Reset. The ${examName} page shows its automatic top ${max}.`
          );
          setDraft(null);
          onOpenChange(false);
        },
        onError: (error) => toast.error(parseErrorMessage(error) || "The educators could not be saved."),
      }
    );
  };

  return (
    <Dialog open={exam !== null} onOpenChange={(open) => !save.isPending && onOpenChange(open)}>
      <ConsoleDialogContent size="lg">
        <ConsoleDialogHeader
          title={`Top educators: ${examName}`}
          description={data?.exam.categoryName ?? (isPending ? "Loading..." : "No category")}
          icon={<Users size={18} />}
        >
          {data && (
            <span className={`${styles.mode} ${isManual ? styles.modeManual : ""}`}>
              {isManual ? "Manual selection" : `Automatic top ${max}`}
            </span>
          )}
        </ConsoleDialogHeader>

        <ConsoleDialogBody>
          {isPending ? (
            <div className={styles.loading} aria-busy="true">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} style={{ height: "3.5rem", width: "100%" }} />
              ))}
            </div>
          ) : !data ? (
            <div className={styles.notice} role="alert">
              <p>The educators for this exam could not be loaded.</p>
              <Button variant="outline" onClick={() => refetch()} disabled={isRefetching}>
                <RotateCw size={14} aria-hidden="true" />
                {isRefetching ? "Retrying..." : "Retry"}
              </Button>
            </div>
          ) : (
            <>
              <section className={styles.block} aria-labelledby="featured-selected-title">
                <div className={styles.blockHead}>
                  <h3 id="featured-selected-title" className={styles.blockTitle}>
                    Selected educators
                  </h3>
                  <span className={styles.counter} aria-live="polite">
                    {selected.length}/{max}
                  </span>
                </div>

                {data.ineligible.length > 0 && (
                  <div className={styles.warning} role="status">
                    <p className={styles.warningTitle}>Hidden from the exam page</p>
                    <ul className={styles.warningList}>
                      {data.ineligible.map((pick) => (
                        <li key={pick.id}>
                          {pick.displayName}: {pick.reason.toLowerCase()}
                        </li>
                      ))}
                    </ul>
                    <p className={styles.warningHint}>Saving removes them from this exam's picks.</p>
                  </div>
                )}

                {selected.length === 0 ? (
                  <div className={styles.autoNote}>
                    <p className={styles.autoNoteText}>
                      Nothing picked. The exam page shows the automatic top {max}: verified educators first, then
                      other teachers of {examName}, each ranked by paid sales in the exam, then followers.
                    </p>
                    {autoTop.length > 0 ? (
                      <ol className={styles.autoList}>
                        {autoTop.map((c) => (
                          <li key={c.id}>{c.displayName}</li>
                        ))}
                      </ol>
                    ) : (
                      <p className={styles.autoNoteText}>No educator has published content in this exam yet.</p>
                    )}
                  </div>
                ) : (
                  <ol className={styles.selectedList}>
                    {selected.map((id, index) => {
                      const educator = byId.get(id);
                      if (!educator) return null;
                      return (
                        <li key={id} className={styles.selectedRow}>
                          <span className={styles.position}>{index + 1}</span>
                          <Avatar educator={educator} />
                          <EducatorText educator={educator} />
                          <span className={styles.rowActions}>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => move(index, -1)}
                              disabled={index === 0}
                              aria-label={`Move ${educator.displayName} up`}
                            >
                              <ArrowUp size={16} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => move(index, 1)}
                              disabled={index === selected.length - 1}
                              aria-label={`Move ${educator.displayName} down`}
                            >
                              <ArrowDown size={16} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => toggle(id)}
                              aria-label={`Remove ${educator.displayName}`}
                            >
                              <X size={16} />
                            </Button>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              <section className={styles.block} aria-labelledby="featured-all-title">
                <div className={styles.blockHead}>
                  <h3 id="featured-all-title" className={styles.blockTitle}>
                    Educators in {examName}
                  </h3>
                  <span className={styles.blockHint}>
                    {data.candidates.filter((c) => c.isVerified).length} verified of {data.candidates.length}
                  </span>
                </div>

                <div className={styles.searchWrap}>
                  <Search size={16} className={styles.searchIcon} aria-hidden="true" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name or subject"
                    aria-label="Search educators"
                    className={styles.searchInput}
                  />
                </div>

                {data.candidates.length === 0 ? (
                  <p className={styles.empty}>
                    No educator has published, public content listed under {examName} yet.
                  </p>
                ) : visibleCandidates.length === 0 ? (
                  <p className={styles.empty}>No educator matches "{search.trim()}".</p>
                ) : (
                  <ul className={styles.candidateList}>
                    {visibleCandidates.map((educator) => {
                      const checked = selected.includes(educator.id);
                      const full = !checked && selected.length >= max;
                      return (
                        <li key={educator.id}>
                          <label
                            className={`${styles.candidate} ${checked ? styles.candidateChecked : ""} ${full ? styles.candidateFull : ""}`}
                            title={full ? `Remove one of the ${max} picks first` : undefined}
                          >
                            <Checkbox checked={checked} disabled={full} onChange={() => toggle(educator.id)} />
                            <Avatar educator={educator} />
                            <EducatorText educator={educator} />
                            {autoTopIds.has(educator.id) && <span className={styles.autoTag}>Auto top {max}</span>}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </ConsoleDialogBody>

        <ConsoleDialogFooter className={styles.footer}>
          <Button
            variant="outline"
            className={styles.reset}
            onClick={() => persist([])}
            disabled={!data || !isManual || save.isPending}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset to default
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button onClick={() => persist(selected)} disabled={!dirty || save.isPending}>
            {save.isPending ? "Saving..." : "Save changes"}
          </Button>
        </ConsoleDialogFooter>
      </ConsoleDialogContent>
    </Dialog>
  );
};