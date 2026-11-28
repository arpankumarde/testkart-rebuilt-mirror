import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  BookOpen,
  Check,
  ClipboardList,
  FileText,
  GripVertical,
  Layers,
  Plus,
  Radio,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Skeleton } from "./Skeleton";
import { ToggleGroup, ToggleGroupItem } from "./ToggleGroup";
import { ConsoleConfirmDialog } from "./ConsoleConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { useTeacherPublicProfileQuery } from "../helpers/useTeacherPublicProfile";
import { useSaveFeaturedResourcesMutation } from "../helpers/useTeacherFeaturedResources";
import {
  FEATURED_KINDS,
  FEATURED_KIND_LABELS,
  MAX_FEATURED_RESOURCES,
  featuredCandidates,
  featuredKey,
  type FeaturedCandidate,
  type FeaturedKind,
} from "../helpers/teacherFeaturedShared";
import styles from "./EditProfileFeaturedSection.module.css";

const KIND_ICON: Record<FeaturedKind, LucideIcon> = {
  course: BookOpen,
  test: ClipboardList,
  live: Radio,
  product: FileText,
  bundle: Layers,
};

const KIND_TONE: Record<FeaturedKind, string> = {
  course: styles.kindCourse,
  test: styles.kindTest,
  live: styles.kindLive,
  product: styles.kindProduct,
  bundle: styles.kindBundle,
};

const Thumb: React.FC<{ item: FeaturedCandidate; className?: string }> = ({ item, className }) => {
  const [failed, setFailed] = useState(false);
  const Icon = KIND_ICON[item.kind];
  return (
    <div className={`${styles.thumb} ${KIND_TONE[item.kind]} ${className ?? ""}`}>
      {item.thumbnailUrl && !failed ? (
        <img src={item.thumbnailUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon size={26} aria-hidden="true" />
      )}
    </div>
  );
};

const SortableSlot: React.FC<{
  item: FeaturedCandidate;
  position: number;
  disabled: boolean;
  onRemove: () => void;
}> = ({ item, position, disabled, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.key,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`${styles.slot} ${isDragging ? styles.slotDragging : ""}`}
    >
      <div className={styles.slotMedia}>
        <Thumb item={item} />
        <span className={styles.position} aria-hidden="true">{position}</span>
        <button
          type="button"
          className={styles.handle}
          aria-label={`Move ${item.title}, position ${position}`}
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} />
        </button>
      </div>
      <div className={styles.slotBody}>
        <span className={`${styles.kindLabel} ${KIND_TONE[item.kind]}`}>{FEATURED_KIND_LABELS[item.kind]}</span>
        <p className={styles.slotTitle} title={item.title}>{item.title}</p>
        <button type="button" className={styles.remove} onClick={onRemove} disabled={disabled}>
          <X size={14} aria-hidden="true" />
          Remove
          <span className={styles.srOnly}> {item.title}</span>
        </button>
      </div>
    </li>
  );
};

type PickerProps = {
  open: boolean;
  candidates: FeaturedCandidate[];
  initial: string[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (keys: string[]) => void;
};

const FeaturedPicker: React.FC<PickerProps> = ({ open, candidates, initial, isSaving, onClose, onSave }) => {
  const [selected, setSelected] = useState<string[]>(initial);
  const [kind, setKind] = useState<"all" | FeaturedKind>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setSelected(initial);
    setKind("all");
    setQuery("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const kinds = FEATURED_KINDS.filter((k) => candidates.some((c) => c.kind === k));
  const needle = query.trim().toLowerCase();
  const visible = candidates.filter(
    (c) => (kind === "all" || c.kind === kind) && (!needle || c.title.toLowerCase().includes(needle))
  );
  const full = selected.length >= MAX_FEATURED_RESOURCES;
  const unchanged = selected.length === initial.length && selected.every((key, i) => key === initial[i]);

  const toggle = (key: string) =>
    setSelected((current) =>
      current.includes(key)
        ? current.filter((k) => k !== key)
        : current.length >= MAX_FEATURED_RESOURCES
          ? current
          : [...current, key]
    );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSaving && onClose()}>
      <DialogContent className={styles.picker}>
        <DialogHeader>
          <DialogTitle className={styles.pickerTitle}>Choose featured resources</DialogTitle>
          <DialogDescription className={styles.pickerDescription}>
            Pick up to {MAX_FEATURED_RESOURCES}. They appear in the order you pick them, and you can drag them later.
          </DialogDescription>
        </DialogHeader>

        <div className={styles.pickerTools}>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" className={styles.searchIcon} />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your resources"
              aria-label="Search your resources"
              className={styles.searchInput}
            />
          </div>
          <div className={styles.chips} role="group" aria-label="Filter by type">
            {(["all", ...kinds] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`${styles.chip} ${kind === k ? styles.chipActive : ""}`}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k === "all" ? "All" : FEATURED_KIND_LABELS[k]}
                <span className={styles.chipCount}>
                  {k === "all" ? candidates.length : candidates.filter((c) => c.kind === k).length}
                </span>
              </button>
            ))}
          </div>
        </div>

        <ul className={styles.pickerList} role="list">
          {visible.map((item) => {
            const order = selected.indexOf(item.key);
            const isOn = order !== -1;
            const blocked = !isOn && full;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  className={`${styles.option} ${isOn ? styles.optionOn : ""}`}
                  aria-pressed={isOn}
                  aria-disabled={blocked || undefined}
                  onClick={() => {
                    if (blocked) {
                      toast.info(`You can feature up to ${MAX_FEATURED_RESOURCES}. Remove one to add another.`);
                      return;
                    }
                    toggle(item.key);
                  }}
                >
                  <Thumb item={item} className={styles.optionThumb} />
                  <span className={styles.optionText}>
                    <span className={styles.optionKind}>{FEATURED_KIND_LABELS[item.kind]}</span>
                    <span className={styles.optionTitle}>{item.title}</span>
                  </span>
                  <span className={styles.optionCheck} aria-hidden="true">
                    {isOn ? order + 1 : <Plus size={14} />}
                  </span>
                </button>
              </li>
            );
          })}
          {visible.length === 0 && <li className={styles.pickerEmpty}>Nothing matches that search.</li>}
        </ul>

        <DialogFooter className={styles.pickerFooter}>
          <span className={full ? styles.counterFull : styles.counter} aria-live="polite">
            {selected.length} of {MAX_FEATURED_RESOURCES} selected
          </span>
          <div className={styles.pickerActions}>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="button" onClick={() => onSave(selected)} disabled={unchanged || isSaving}>
              {isSaving ? "Saving..." : "Save picks"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/**
 * Edit profile panel for the Featured resources shelf on the public page.
 * Reads the published profile (the same data the page renders) for what can be
 * picked, and saves every change straight away.
 */
export const EditProfileFeaturedSection: React.FC<{ slug: string | null; onGoToLinks: () => void }> = ({
  slug,
  onGoToLinks,
}) => {
  const { data, isLoading, isError, refetch } = useTeacherPublicProfileQuery(slug ?? "");
  const save = useSaveFeaturedResourcesMutation(slug);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmAuto, setConfirmAuto] = useState(false);

  const candidates = useMemo(() => (data ? featuredCandidates(data) : []), [data]);
  const byKey = useMemo(() => new Map(candidates.map((c) => [c.key, c])), [candidates]);
  const savedPicks = useMemo(
    () =>
      (data?.featured ?? [])
        .map((ref) => byKey.get(featuredKey(ref.kind, ref.id)))
        .filter((item): item is FeaturedCandidate => !!item)
        .slice(0, MAX_FEATURED_RESOURCES),
    [data?.featured, byKey]
  );
  const savedSignature = savedPicks.map((item) => item.key).join("|");
  const [picks, setPicks] = useState<FeaturedCandidate[]>(savedPicks);

  useEffect(() => {
    if (!save.isPending) setPicks(savedPicks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedSignature]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const commit = (next: FeaturedCandidate[], message: string, onDone?: () => void) => {
    const previous = picks;
    setPicks(next);
    save.mutate(
      next.map(({ kind, id }) => ({ kind, id })),
      {
        onSuccess: () => {
          toast.success(message);
          onDone?.();
        },
        onError: (error) => {
          setPicks(previous);
          toast.error(error instanceof Error ? error.message : "Could not save your featured resources.");
        },
      }
    );
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = picks.findIndex((item) => item.key === active.id);
    const to = picks.findIndex((item) => item.key === over.id);
    if (from === -1 || to === -1) return;
    commit(arrayMove(picks, from, to), "Order saved.");
  };

  const handlePickerSave = (keys: string[]) => {
    const next = keys.map((key) => byKey.get(key)).filter((item): item is FeaturedCandidate => !!item);
    commit(
      next,
      next.length === 0 ? "Your page is back to the automatic mix." : "Featured resources saved.",
      () => setPickerOpen(false)
    );
  };

  if (!slug) {
    return (
      <div className={styles.notice}>
        <p>Your page needs an address before you can feature anything on it.</p>
        <Button type="button" variant="outline" size="sm" onClick={onGoToLinks}>
          Choose an address
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className={styles.grid} aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className={styles.slotSkeleton} />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className={styles.notice}>
        <p>Your published resources could not be loaded.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className={styles.notice}>
        <p>Publish a course, test series, study notes or bundle first. Published items can be featured here.</p>
      </div>
    );
  }

  const handPicked = picks.length > 0;
  const emptySlots = MAX_FEATURED_RESOURCES - picks.length;

  return (
    <div className={styles.section}>
      <div className={styles.toolbar}>
        <ToggleGroup
          type="single"
          value={handPicked ? "picked" : "auto"}
          onValueChange={(next) => {
            if (next === "picked" && !handPicked) setPickerOpen(true);
            if (next === "auto" && handPicked) setConfirmAuto(true);
          }}
          size="sm"
          variant="outline"
          aria-label="How Featured resources is filled"
          className={styles.modeToggle}
        >
          <ToggleGroupItem value="picked" aria-label="Hand-picked">
            <Sparkles size={15} />
            Hand-picked
          </ToggleGroupItem>
          <ToggleGroupItem value="auto" aria-label="Automatic mix">
            <Wand2 size={15} />
            Automatic mix
          </ToggleGroupItem>
        </ToggleGroup>
        <span className={handPicked ? styles.countBadge : styles.countBadgeMuted}>
          {picks.length} of {MAX_FEATURED_RESOURCES}
        </span>
      </div>

      {handPicked ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={picks.map((item) => item.key)} strategy={rectSortingStrategy}>
            <ol className={styles.grid} aria-label="Featured resources, in display order">
              {picks.map((item, index) => (
                <SortableSlot
                  key={item.key}
                  item={item}
                  position={index + 1}
                  disabled={save.isPending}
                  onRemove={() =>
                    commit(
                      picks.filter((pick) => pick.key !== item.key),
                      picks.length === 1 ? "Your page is back to the automatic mix." : "Removed from featured."
                    )
                  }
                />
              ))}
              {Array.from({ length: emptySlots }).map((_, i) => (
                <li key={`empty-${i}`} className={styles.emptySlotItem}>
                  <button
                    type="button"
                    className={styles.emptySlot}
                    onClick={() => setPickerOpen(true)}
                    disabled={save.isPending}
                  >
                    <Plus size={18} aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </li>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      ) : (
        <div className={styles.autoState}>
          <span className={styles.autoIcon} aria-hidden="true">
            <Wand2 size={20} />
          </span>
          <div className={styles.autoText}>
            <p className={styles.autoTitle}>Your page picks for you right now</p>
            <p className={styles.autoDescription}>
              It shows a mix of your {candidates.length} published resources, a few from each type. Pick your own to
              choose exactly what students see first.
            </p>
          </div>
          <Button type="button" onClick={() => setPickerOpen(true)} className={styles.autoButton}>
            <Plus size={16} />
            Pick resources
          </Button>
        </div>
      )}

      {handPicked && (
        <div className={styles.footer}>
          <p className={styles.hint}>
            <Check size={14} aria-hidden="true" />
            Saved as you go. Drag the handle to change the order.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(true)} disabled={save.isPending}>
            <Plus size={15} />
            Add or change
          </Button>
        </div>
      )}

      <FeaturedPicker
        open={pickerOpen}
        candidates={candidates}
        initial={picks.map((item) => item.key)}
        isSaving={save.isPending}
        onClose={() => setPickerOpen(false)}
        onSave={handlePickerSave}
      />

      <ConsoleConfirmDialog
        open={confirmAuto}
        onOpenChange={(open) => !open && setConfirmAuto(false)}
        icon={<Wand2 size={20} />}
        title="Switch to the automatic mix?"
        description={`Your ${picks.length} picks are cleared and your page goes back to showing a mix of your resources.`}
        confirmLabel="Switch"
        pendingLabel="Saving..."
        isPending={save.isPending}
        onConfirm={() => commit([], "Your page is back to the automatic mix.", () => setConfirmAuto(false))}
      />
    </div>
  );
};
