import React, { useEffect, useState } from "react";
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
import { AlertTriangle, BookOpen, Check, ClipboardList, FileText, GripVertical, Plus, Search, Sparkles, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";
import { Skeleton } from "./Skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./Dialog";
import { useDebounce } from "../helpers/useDebounce";
import {
  useAdminCatalogueFeaturedPicksQuery,
  useAdminCatalogueFeaturedSearchQuery,
  useSaveCatalogueFeaturedPicksMutation,
} from "../helpers/useCatalogueFeatured";
import {
  CATALOGUE_FEATURED_META,
  MAX_CATALOGUE_FEATURED,
  type CatalogueFeaturedSection,
} from "../helpers/catalogueFeaturedShared";
import type { CatalogueFeaturedCandidate } from "../endpoints/admin/featured-listings/picks_GET.schema";
import styles from "./AdminCatalogueFeaturedDialog.module.css";

const SECTION_ICON: Record<CatalogueFeaturedSection, LucideIcon> = {
  courses: BookOpen,
  tests: ClipboardList,
  notes: FileText,
};

const Thumb: React.FC<{ item: CatalogueFeaturedCandidate; section: CatalogueFeaturedSection; className?: string }> = ({
  item,
  section,
  className,
}) => {
  const [failed, setFailed] = useState(false);
  const Icon = SECTION_ICON[section];
  return (
    <div className={`${styles.thumb} ${className ?? ""}`}>
      {item.thumbnailUrl && !failed ? (
        <img src={item.thumbnailUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon size={22} aria-hidden="true" />
      )}
    </div>
  );
};

const SortableSlot: React.FC<{
  item: CatalogueFeaturedCandidate;
  section: CatalogueFeaturedSection;
  position: number;
  disabled: boolean;
  onRemove: () => void;
}> = ({ item, section, position, disabled, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`${styles.slot} ${isDragging ? styles.slotDragging : ""} ${item.isLive ? "" : styles.slotOff}`}
    >
      <div className={styles.slotMedia}>
        <Thumb item={item} section={section} />
        <span className={styles.position} aria-hidden="true">{position}</span>
        <button
          type="button"
          className={styles.handle}
          aria-label={`Move ${item.title}, position ${position}`}
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={15} />
        </button>
      </div>
      <div className={styles.slotBody}>
        <p className={styles.slotTitle} title={item.title}>{item.title}</p>
        <p className={styles.slotTeacher} title={item.teacherName}>{item.teacherName}</p>
        {!item.isLive && (
          <span className={styles.offFlag}>
            <AlertTriangle size={12} aria-hidden="true" />
            Not live, hidden
          </span>
        )}
        <button type="button" className={styles.remove} onClick={onRemove} disabled={disabled}>
          <X size={13} aria-hidden="true" />
          Remove
          <span className={styles.srOnly}> {item.title}</span>
        </button>
      </div>
    </li>
  );
};

type DialogProps = {
  section: CatalogueFeaturedSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Picks the Featured row of a public catalogue hub: up to four items, in order. Changes stay in
 * the dialog until Save, which replaces the row in one go.
 */
export const AdminCatalogueFeaturedDialog: React.FC<DialogProps> = ({ section, open, onOpenChange }) => {
  const meta = CATALOGUE_FEATURED_META[section];
  const picksQuery = useAdminCatalogueFeaturedPicksQuery(section, open);
  const save = useSaveCatalogueFeaturedPicksMutation();

  const [picks, setPicks] = useState<CatalogueFeaturedCandidate[]>([]);
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 300);
  const searchQuery = useAdminCatalogueFeaturedSearchQuery(section, debouncedSearch, open);

  useEffect(() => {
    if (!open) {
      setLoadedFor(null);
      setSearch("");
      return;
    }
    if (picksQuery.data && loadedFor !== picksQuery.dataUpdatedAt) {
      setPicks(picksQuery.data.items);
      setLoadedFor(picksQuery.dataUpdatedAt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, picksQuery.data, picksQuery.dataUpdatedAt]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const saved = picksQuery.data?.items ?? [];
  const unchanged = saved.length === picks.length && saved.every((item, i) => item.id === picks[i]?.id);
  const full = picks.length >= MAX_CATALOGUE_FEATURED;
  const pickedIds = new Set(picks.map((item) => item.id));
  const hasOffPick = picks.some((item) => !item.isLive);
  const ready = !!picksQuery.data && loadedFor !== null;

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = picks.findIndex((item) => item.id === active.id);
    const to = picks.findIndex((item) => item.id === over.id);
    if (from === -1 || to === -1) return;
    setPicks(arrayMove(picks, from, to));
  };

  const toggle = (item: CatalogueFeaturedCandidate) => {
    if (pickedIds.has(item.id)) {
      setPicks(picks.filter((pick) => pick.id !== item.id));
      return;
    }
    if (full) {
      toast.info(`The row holds ${MAX_CATALOGUE_FEATURED}. Remove one to add another.`);
      return;
    }
    setPicks([...picks, item]);
  };

  const handleSave = () => {
    save.mutate(
      { section, itemIds: picks.map((item) => item.id) },
      {
        onSuccess: (data) => {
          toast.success(
            data.items.length === 0
              ? `The Featured row on ${meta.pagePath} is cleared.`
              : `Saved. ${meta.pagePath} shows these ${data.items.length} first.`
          );
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error(error instanceof Error ? error.message : "Could not save the Featured row.");
        },
      }
    );
  };

  const results = searchQuery.data?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent className={styles.dialog}>
        <DialogHeader>
          <DialogTitle>Featured row on {meta.pagePath}</DialogTitle>
          <DialogDescription className={styles.description}>
            Pick up to {MAX_CATALOGUE_FEATURED} {meta.noun} for the first row of the public page, above everything
            else. Drag to change the order.
          </DialogDescription>
        </DialogHeader>

        {picksQuery.isError ? (
          <div className={styles.resultsEmpty}>
            <p>{picksQuery.error instanceof Error ? picksQuery.error.message : "The current picks could not be loaded."}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => picksQuery.refetch()}>
              Try again
            </Button>
          </div>
        ) : !ready ? (
          <div className={styles.slots} aria-busy="true">
            {Array.from({ length: MAX_CATALOGUE_FEATURED }).map((_, i) => (
              <Skeleton key={i} className={styles.slotSkeleton} />
            ))}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={picks.map((item) => item.id)} strategy={rectSortingStrategy}>
              <ol className={styles.slots} aria-label={`Featured ${meta.noun}, in display order`}>
                {picks.map((item, index) => (
                  <SortableSlot
                    key={item.id}
                    item={item}
                    section={section}
                    position={index + 1}
                    disabled={save.isPending}
                    onRemove={() => setPicks(picks.filter((pick) => pick.id !== item.id))}
                  />
                ))}
                {Array.from({ length: MAX_CATALOGUE_FEATURED - picks.length }).map((_, i) => (
                  <li key={`empty-${i}`} className={styles.emptySlot}>
                    <span className={styles.emptyNumber} aria-hidden="true">{picks.length + i + 1}</span>
                    Empty
                  </li>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}

        <div className={styles.pickerHead}>
          <p className={styles.pickerLabel}>Published {meta.noun}</p>
          <div className={styles.searchField}>
            <Search size={16} aria-hidden="true" className={styles.searchIcon} />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title or teacher"
              aria-label={`Search published ${meta.noun}`}
              className={styles.searchInput}
            />
          </div>
        </div>

        <ul className={styles.results} role="list" aria-busy={searchQuery.isFetching}>
          {searchQuery.isLoading
            ? Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className={styles.resultButton}>
                  <Skeleton style={{ width: "4rem", height: "2.25rem" }} />
                  <Skeleton style={{ height: "0.875rem", width: "60%" }} />
                </li>
              ))
            : results.map((item) => {
                const order = picks.findIndex((pick) => pick.id === item.id);
                const isOn = order !== -1;
                const blocked = !isOn && full;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`${styles.resultButton} ${isOn ? styles.resultOn : ""}`}
                      aria-pressed={isOn}
                      aria-disabled={blocked || !ready || undefined}
                      onClick={() => ready && toggle(item)}
                    >
                      <Thumb item={item} section={section} className={styles.resultThumb} />
                      <span className={styles.resultText}>
                        <span className={styles.resultTitle}>{item.title}</span>
                        <span className={styles.resultTeacher}>{item.teacherName}</span>
                      </span>
                      <span className={styles.resultAction} aria-hidden="true">
                        {isOn ? (
                          <>
                            <Check size={12} />
                            Slot {order + 1}
                          </>
                        ) : (
                          <>
                            <Plus size={12} />
                            Add
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
          {!searchQuery.isLoading && results.length === 0 && (
            <li className={styles.resultsEmpty}>
              {debouncedSearch ? `No published ${meta.noun} match "${debouncedSearch}".` : `No published ${meta.noun} yet.`}
            </li>
          )}
        </ul>

        <DialogFooter className={styles.footer}>
          <p className={styles.footerNote}>
            {hasOffPick
              ? "Remove the picks that are not live before saving."
              : "The public page picks this up within 30 minutes."}
          </p>
          <div className={styles.footerActions}>
            {picks.length > 0 && (
              <Button type="button" variant="ghost" onClick={() => setPicks([])} disabled={save.isPending}>
                Clear all
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSave} disabled={!ready || unchanged || hasOffPick || save.isPending}>
              {save.isPending ? "Saving..." : "Save row"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Header button for an admin catalogue page that opens the hub's Featured row picker. */
export const AdminCatalogueFeaturedButton: React.FC<{ section: CatalogueFeaturedSection }> = ({ section }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Sparkles size={16} />
        Featured on {CATALOGUE_FEATURED_META[section].pagePath}
      </Button>
      <AdminCatalogueFeaturedDialog section={section} open={open} onOpenChange={setOpen} />
    </>
  );
};
