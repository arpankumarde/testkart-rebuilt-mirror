import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { WINTER_THEME_ENABLED } from "../helpers/winterTheme";
import { WinterHeroOverlay } from "./WinterHeroOverlay";
import { useSearchIntentMenu } from "./SearchIntentMenu";
import { searchPath } from "../helpers/searchIntents";
import styles from "./HomepageSearchHero.module.css";

/** `guide` is an optional campaign character shown beside or under the search box (see LuckyDwarfGuide). */
export function HomepageSearchHero({ guide }: { guide?: ReactNode }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const intentMenu = useSearchIntentMenu(query);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      intentMenu.recordSearch(query);
      navigate(searchPath(query));
    }
  };

  return (
    <section className={styles.hero}>
      {WINTER_THEME_ENABLED && <WinterHeroOverlay />}
      <div className={styles.inner}>
        <div className={styles.content}>
          <h1 className={styles.title}>Find mock tests, courses & study notes</h1>
          <p className={styles.subtitle}>All made by real teachers and coaching institutes</p>
          <form className={styles.searchForm} onSubmit={handleSearch}>
            <div className={styles.inputWrapper}>
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search mock tests, teachers, courses, exams..."
                value={query}
                onChange={(e) => { setQuery(e.target.value); intentMenu.recordChange(e.target.value); }}
                aria-label="Search Testkart"
                {...intentMenu.inputProps}
              />
              <button type="submit" className={styles.searchIconBtn} aria-label="Search">
                <Search size={20} />
              </button>
              {intentMenu.menu}
            </div>
          </form>
        </div>
        {guide}
      </div>
    </section>
  );
}