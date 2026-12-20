import React from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { isLinkAddress, isOwnLink, MAX_LINK_LABEL, MAX_OWN_LINKS, newOwnLinkId, type ArrangedLink } from "../helpers/storeAppearance";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { Input } from "./Input";
import { Switch } from "./Switch";
import styles from "./StoreLinksEditor.module.css";

/** What stops these links from being saved, or null. */
export function linksProblem(links: ArrangedLink[]): string | null {
  const own = links.filter((link) => isOwnLink(link.id));
  if (own.some((link) => !link.label.trim())) return "Give each link you added a name.";
  if (own.some((link) => !isLinkAddress(link.href.trim()))) return "Start each link you added with https:// or, for a page of your website, with /.";
  return null;
}

const LinkRow = ({
  link,
  disabled,
  onChange,
  onRemove,
}: {
  link: ArrangedLink;
  disabled: boolean;
  onChange: (part: Partial<ArrangedLink>) => void;
  onRemove: () => void;
}) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: link.id, disabled });
  const own = isOwnLink(link.id);
  const name = link.label || link.usualLabel || "New link";
  const on = link.show !== "hidden";

  return (
    <li
      ref={setNodeRef}
      className={styles.row}
      data-dragging={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className={styles.handle}
        aria-label={`Move ${name}`}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={18} aria-hidden="true" />
      </button>
      <div className={styles.fields}>
        <Input
          value={link.label}
          maxLength={MAX_LINK_LABEL}
          placeholder={link.usualLabel || "Name"}
          aria-label={own ? "Name of your link" : `Name shown for ${link.usualLabel}`}
          disabled={disabled}
          onChange={(event) => onChange({ label: event.target.value })}
          onBlur={() => !own && !link.label.trim() && onChange({ label: link.usualLabel })}
        />
        {own ? (
          <Input
            value={link.href}
            maxLength={500}
            placeholder="https://example.com"
            aria-label={`Address of ${name}`}
            disabled={disabled}
            onChange={(event) => onChange({ href: event.target.value })}
          />
        ) : (
          <span className={styles.address}>{link.href}</span>
        )}
        {!link.hasContent && on && (
          <label className={styles.empty}>
            <Checkbox
              checked={link.show === "always"}
              disabled={disabled}
              onChange={(event) => onChange({ show: event.target.checked ? "always" : "auto" })}
            />
            <span>{link.show === "always" ? "Shown, although this page is empty" : "Hidden until it has content. Show it anyway"}</span>
          </label>
        )}
      </div>
      {own && (
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete ${name}`} disabled={disabled} onClick={onRemove}>
          <Trash2 size={16} aria-hidden="true" />
        </Button>
      )}
      <Switch
        checked={on}
        disabled={disabled}
        aria-label={`Show ${name}`}
        onCheckedChange={(checked) => onChange({ show: checked ? "auto" : "hidden" })}
      />
    </li>
  );
};

/** Links in the order they are shown: drag to move, rename, switch on or off, and add your own. */
export const StoreLinksEditor = ({
  label,
  links,
  disabled,
  onChange,
}: {
  label: string;
  links: ArrangedLink[];
  disabled: boolean;
  onChange: (links: ArrangedLink[]) => void;
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const ids = links.map((link) => link.id);

  const move = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange(arrayMove(links, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  return (
    <div className={styles.editor}>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={move}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className={styles.list} aria-label={label}>
            {links.map((link) => (
              <LinkRow
                key={link.id}
                link={link}
                disabled={disabled}
                onChange={(part) => onChange(links.map((one) => (one.id === link.id ? { ...one, ...part } : one)))}
                onRemove={() => onChange(links.filter((one) => one.id !== link.id))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {links.filter((link) => isOwnLink(link.id)).length < MAX_OWN_LINKS && (
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange([...links, { id: newOwnLinkId(), label: "", usualLabel: "", href: "", show: "auto", hasContent: true }])}
          >
            <Plus size={16} aria-hidden="true" /> Add your own link
          </Button>
        </div>
      )}
    </div>
  );
};