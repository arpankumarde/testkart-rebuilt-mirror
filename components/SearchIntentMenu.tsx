import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, type LucideIcon } from "lucide-react";
import { useDebounce } from "../helpers/useDebounce";
import { useSettledSearchDemand } from "../helpers/useSearchDemand";
import { MIN_SEARCH_LENGTH, useSearchIntents } from "../helpers/useSiteSearch";
import {
  EXAM_GUIDE_DESCRIPTION,
  EXAM_GUIDE_ICON,
  examGuidePath,
  searchIntentOptions,
  searchPath,
} from "../helpers/searchIntents";
import styles from "./SearchIntentMenu.module.css";

const MENU_EXAM_GUIDES = 2;

type MenuItem = {
  key: string;
  href: string;
  Icon: LucideIcon;
  tone: "peach" | "lavender" | "blue" | "sage";
  title: string;
  meta: string;
};

/**
 * Turns a search box into a combobox that asks what the student is after ("Prepare for NEET",
 * "Find a NEET teacher", "NEET news") as they type. Spread `inputProps` on the input and render
 * `menu` inside a positioned wrapper around it. Enter with no option picked submits the form as before.
 */
export function useSearchIntentMenu(query: string): {
  inputProps: React.InputHTMLAttributes<HTMLInputElement> & { role: "combobox" };
  menu: ReactNode;
  recordSearch: (query: string) => void;
  recordChange: (query: string) => void;
} {
  const navigate = useNavigate();
  const demand = useSettledSearchDemand();
  const recordSearch = demand.commit;
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const debounced = useDebounce(query.trim(), 250);
  const typed = query.trim().length >= MIN_SEARCH_LENGTH;
  const { data, isFetching, isError } = useSearchIntents(debounced, { keepPrevious: true });

  const items = useMemo<MenuItem[]>(() => {
    if (!data || debounced.length < MIN_SEARCH_LENGTH) return [];
    return [
      ...searchIntentOptions(data).map((o) => ({
        key: o.intent,
        href: searchPath(debounced, o.intent),
        Icon: o.Icon,
        tone: o.tone,
        title: o.title,
        meta: o.summary,
      })),
      ...data.exams.slice(0, MENU_EXAM_GUIDES).map((exam) => ({
        key: `exam-${exam.examSlug}`,
        href: examGuidePath(exam.examSlug),
        Icon: EXAM_GUIDE_ICON,
        tone: "sage" as const,
        title: `${exam.examName} exam guide`,
        meta: EXAM_GUIDE_DESCRIPTION,
      })),
    ];
  }, [data, debounced]);

  useEffect(() => setActive(-1), [items]);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const pick = (item: MenuItem) => {
    recordSearch(debounced);
    close();
    navigate(item.href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      close();
      return;
    }
    if (!typed || items.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // -1 is the input itself, so the cycle runs input, options..., input.
      setActive((i) => {
        const next = i + step;
        if (next >= items.length) return -1;
        if (next < -1) return items.length - 1;
        return next;
      });
      return;
    }
    if (e.key === "Enter" && open && active >= 0 && items[active]) {
      e.preventDefault();
      pick(items[active]);
    }
  };

  const showMenu = open && typed;
  const waiting = items.length === 0 && (isFetching || debounced !== query.trim());

  const menu = showMenu ? (
    <div className={styles.menu} id={listId} role="listbox" aria-label="What are you looking for?">
      <p className={styles.heading}>What are you looking for?</p>
      {items.map((item, index) => (
        <Link
          key={item.key}
          id={`${listId}-${index}`}
          to={item.href}
          role="option"
          aria-selected={index === active}
          className={`${styles.option} ${index === active ? styles.active : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => setActive(index)}
          onClick={() => { recordSearch(debounced); close(); }}
        >
          <span className={`${styles.icon} ${styles[item.tone]}`} aria-hidden="true">
            <item.Icon size={18} />
          </span>
          <span className={styles.text}>
            <span className={styles.title}>{item.title}</span>
            <span className={styles.meta}>{item.meta}</span>
          </span>
          <ArrowRight size={16} className={styles.arrow} aria-hidden="true" />
        </Link>
      ))}
      {waiting && (
        <p className={styles.status}>
          <Loader2 size={16} className={styles.spinner} aria-hidden="true" /> Looking for matches...
        </p>
      )}
      {!waiting && items.length === 0 && (
        <p className={styles.status}>
          {isError ? "Search is not responding. Press Enter to try again." : `Nothing matches "${debounced}" yet. Try an exam name such as SSC CGL or NEET.`}
        </p>
      )}
    </div>
  ) : null;

  return {
    recordSearch,
    recordChange: demand.change,
    inputProps: {
      role: "combobox",
      autoComplete: "off",
      "aria-autocomplete": "list",
      "aria-expanded": showMenu,
      "aria-controls": showMenu ? listId : undefined,
      "aria-activedescendant": showMenu && active >= 0 ? `${listId}-${active}` : undefined,
      onFocus: () => setOpen(true),
      onBlur: () => { demand.commit(); close(); },
      onInput: () => setOpen(true),
      onKeyDown,
    },
    menu,
  };
}
