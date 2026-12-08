import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Search } from "lucide-react";
import {
  useAdminGrantIntroOffer,
  useAdminIntroOffers,
  useAdminRevokeIntroOffer,
  useAdminSearchTeachers,
} from "../helpers/adminSubscriptionsHooks";
import { useDebounce } from "../helpers/useDebounce";
import type { IntroOfferStatus, IntroOfferView, OfferablePlan } from "../endpoints/admin/subscriptions/intro-offers_GET.schema";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Input } from "./Input";
import { Textarea } from "./Textarea";
import { Skeleton } from "./Skeleton";
import { Dialog } from "./Dialog";
import { ConsoleDialogContent, ConsoleDialogHeader, ConsoleDialogBody, ConsoleDialogFooter } from "./ConsoleDialog";
import { ConsoleConfirmDialog } from "./ConsoleConfirmDialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectGroup, SelectItem } from "./Select";
import styles from "./AdminSubscriptionPlansManager.module.css";
import search from "./StartTrialDialog.module.css";
import own from "./AdminIntroOffers.module.css";

const INTRO_DAYS = 30;
const inr = (n: number) => `₹${(Math.round(n * 100) / 100).toLocaleString("en-IN")}`;
const day = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const per = (cycle: "quarterly" | "yearly") => (cycle === "yearly" ? "a year" : "a quarter");
const every = (cycle: "quarterly" | "yearly") => (cycle === "yearly" ? "every year" : "every quarter");

const STATUS_BADGE: Record<IntroOfferStatus, { label: string; variant: "default" | "secondary" | "success" }> = {
  open: { label: "Open", variant: "success" },
  used: { label: "Used", variant: "default" },
  revoked: { label: "Withdrawn", variant: "secondary" },
  expired: { label: "Expired", variant: "secondary" },
};

/** First-month offers admin gives single teachers on a quarterly or yearly plan (helpers/teacherIntroOffer). */
export const AdminIntroOffers: React.FC = () => {
  const { data, isFetching, isError, refetch } = useAdminIntroOffers();
  const revoke = useAdminRevokeIntroOffer();
  const [giving, setGiving] = useState(false);
  const [withdrawing, setWithdrawing] = useState<IntroOfferView | null>(null);

  const offers = data?.offers ?? [];

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>First-month offers</h2>
          <p className={styles.panelDescription}>
            Give one teacher their first month on a quarterly or yearly plan at your price, even if they used the intro offer
            before. They pay it with autopay on Fees &amp; billing; after {INTRO_DAYS} days autopay takes the plan's full price,
            then again each quarter or year. Each offer covers one sign-up, and you can give the same teacher another one later.
          </p>
        </div>
        <Button onClick={() => setGiving(true)} disabled={!data}>
          <Plus size={16} /> Give offer
        </Button>
      </div>

      {isFetching && !data ? (
        <div className={own.list}>
          {[0, 1].map((i) => (
            <Skeleton key={i} style={{ height: "6rem", width: "100%" }} />
          ))}
        </div>
      ) : isError ? (
        <p className={styles.emptyState}>
          Could not load offers.{" "}
          <Button variant="ghost" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </p>
      ) : offers.length === 0 ? (
        <p className={styles.emptyState}>No first-month offers yet.</p>
      ) : (
        <div className={own.list}>
          {offers.map((offer) => {
            const badge = STATUS_BADGE[offer.status];
            return (
              <article key={offer.id} className={styles.card}>
                <div className={styles.cardHeader}>
                  <div className={styles.stack}>
                    <span className={styles.primaryLine}>
                      <span className={styles.truncate}>{offer.teacherName}</span>
                      <Badge variant={badge.variant} className={styles.flag}>
                        {badge.label}
                      </Badge>
                    </span>
                    <span className={styles.secondaryLine}>
                      {offer.teacherEmail ?? "No email"} · ID {offer.teacherId}
                    </span>
                  </div>
                  {offer.status === "open" && (
                    <Button variant="outline" size="sm" onClick={() => setWithdrawing(offer)}>
                      Withdraw
                    </Button>
                  )}
                </div>
                <p className={own.terms}>
                  {offer.planName}: <strong>{inr(offer.price)}</strong> for the first month, then {inr(offer.planPrice)}{" "}
                  {per(offer.planCycle)}
                </p>
                <dl className={styles.cardStats}>
                  <div className={styles.cardStat}>
                    <dt>Given</dt>
                    <dd>
                      {day(offer.createdAt)} by {offer.grantedBy}
                    </dd>
                  </div>
                  <div className={styles.cardStat}>
                    <dt>{offer.status === "open" ? "Open until" : "Was open until"}</dt>
                    <dd>{day(offer.expiresAt)}</dd>
                  </div>
                  {offer.usedAt && (
                    <div className={styles.cardStat}>
                      <dt>Paid on</dt>
                      <dd>{day(offer.usedAt)}</dd>
                    </div>
                  )}
                  {offer.revokedAt && (
                    <div className={styles.cardStat}>
                      <dt>Withdrawn</dt>
                      <dd>
                        {day(offer.revokedAt)}
                        {offer.revokedBy ? ` by ${offer.revokedBy}` : ""}
                      </dd>
                    </div>
                  )}
                </dl>
                {offer.note && <p className={own.note}>Note: {offer.note}</p>}
              </article>
            );
          })}
        </div>
      )}

      {data && <GiveOfferDialog open={giving} plans={data.plans} onOpenChange={setGiving} />}

      <ConsoleConfirmDialog
        open={!!withdrawing}
        onOpenChange={(open) => !open && setWithdrawing(null)}
        tone="destructive"
        title="Withdraw this offer?"
        description={
          withdrawing
            ? `${withdrawing.teacherName} will no longer see ${inr(withdrawing.price)} for the first month of ${withdrawing.planName}.`
            : undefined
        }
        confirmLabel="Withdraw"
        pendingLabel="Withdrawing..."
        cancelLabel="Keep it"
        isPending={revoke.isPending}
        onConfirm={() =>
          withdrawing &&
          revoke.mutate(
            { offerId: withdrawing.id },
            {
              onSuccess: () => {
                toast.success("Offer withdrawn.");
                setWithdrawing(null);
              },
              onError: (err) => toast.error(err instanceof Error ? err.message : "Could not withdraw the offer."),
            }
          )
        }
      />
    </div>
  );
};

const GiveOfferDialog: React.FC<{
  open: boolean;
  plans: OfferablePlan[];
  onOpenChange: (open: boolean) => void;
}> = ({ open, plans, onOpenChange }) => {
  const grant = useAdminGrantIntroOffer();
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [teacher, setTeacher] = useState<{ id: number; name: string } | null>(null);
  const [planId, setPlanId] = useState("");
  const [price, setPrice] = useState("");
  const [validDays, setValidDays] = useState("15");
  const [note, setNote] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);

  const debounced = useDebounce(query, 300);
  const results = useAdminSearchTeachers(debounced);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTeacher(null);
    setDropdownOpen(false);
    const individual = plans.find((p) => /^Individual\b/.test(p.name));
    setPlanId(String((individual ?? plans[0])?.id ?? ""));
    setPrice("");
    setValidDays("15");
    setNote("");
  }, [open, plans]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const plan = plans.find((p) => String(p.id) === planId);
  const priceNum = Number(price);
  const daysNum = Number(validDays);
  const priceError =
    price === "" ? null : !(priceNum >= 1) ? "Enter at least ₹1." : plan && priceNum >= plan.price ? `Must be below ${inr(plan.price)}.` : null;
  const daysError = validDays === "" || (Number.isInteger(daysNum) && daysNum >= 1 && daysNum <= 90) ? null : "Use 1 to 90 days.";
  const canSubmit = !!teacher && !!plan && price !== "" && !priceError && validDays !== "" && !daysError && !grant.isPending;

  const submit = () => {
    if (!teacher || !plan) return;
    grant.mutate(
      { teacherId: teacher.id, planId: plan.id, price: priceNum, validDays: daysNum, note: note.trim() || undefined },
      {
        onSuccess: (res) => {
          toast.success(res.replacedOfferId ? "Offer given. It replaces their earlier open offer." : "Offer given.");
          onOpenChange(false);
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : "Could not give the offer."),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !grant.isPending && onOpenChange(o)}>
      <ConsoleDialogContent>
        <ConsoleDialogHeader
          title="Give a first-month offer"
          description="The teacher sees this price on Fees & billing and pays it with autopay. A new offer replaces any open one they have."
        />
        <ConsoleDialogBody>
          <div className={own.field}>
            <span>Teacher</span>
            <div className={search.searchContainer} ref={searchRef}>
              <Search className={search.searchIcon} />
              <Input
                placeholder="Search by name or email..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setTeacher(null);
                  setDropdownOpen(true);
                }}
                onFocus={() => setDropdownOpen(true)}
                className={search.searchInput}
                autoComplete="off"
                aria-label="Teacher"
              />
              {dropdownOpen && debounced.length >= 2 && (
                <div className={search.dropdown}>
                  {results.isFetching ? (
                    <div className={search.dropdownLoading}>
                      <Loader2 className={search.spinner} />
                      <span>Searching...</span>
                    </div>
                  ) : results.data?.teachers.length ? (
                    <ul className={search.dropdownList}>
                      {results.data.teachers.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            className={`${search.dropdownItem} ${own.optionButton}`}
                            onClick={() => {
                              setTeacher({ id: t.id, name: t.displayName });
                              setQuery(t.displayName);
                              setDropdownOpen(false);
                            }}
                          >
                            <span className={search.teacherName}>{t.displayName}</span>
                            {t.email && <span className={search.teacherEmail}>{t.email}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className={search.dropdownEmpty}>No teachers found.</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className={styles.formRow}>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>Plan</span>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick a plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {plans.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}, {inr(p.price)} {per(p.billingCycle)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>First month (₹)</span>
              <Input type="number" min="1" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1999" />
              {priceError && <span className={own.error}>{priceError}</span>}
            </label>
            <label className={`${styles.flex1} ${own.field}`}>
              <span>Open for (days)</span>
              <Input type="number" min="1" max="90" step="1" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
              {daysError && <span className={own.error}>{daysError}</span>}
            </label>
          </div>

          {plan && price !== "" && !priceError && (
            <p className={own.summary}>
              {teacher ? teacher.name : "The teacher"} pays <strong>{inr(priceNum)}</strong> today for {INTRO_DAYS} days of{" "}
              {plan.name}. Autopay then takes <strong>{inr(plan.price)}</strong> and the same {every(plan.billingCycle)} until
              they stop it.
              {plan.price > 15000 && " Above ₹15,000 UPI autopay is not available, so they will need card autopay."}
            </p>
          )}

          <label className={own.field}>
            <span>Note (only the team sees this)</span>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Asked on call, used the intro offer in October" />
          </label>
        </ConsoleDialogBody>
        <ConsoleDialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={grant.isPending}>
            Cancel
          </Button>
          <Button disabled={!canSubmit} onClick={submit}>
            {grant.isPending ? "Giving..." : "Give offer"}
          </Button>
        </ConsoleDialogFooter>
      </ConsoleDialogContent>
    </Dialog>
  );
};