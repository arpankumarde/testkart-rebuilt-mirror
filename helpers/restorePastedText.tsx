/*
 * Text pasted from Word can lose its tables and lists: every cell and every list item arrives as a
 * paragraph of its own. restorePastedText puts them back. The columns have to be worked out from the
 * cells, so anything that could be read in two ways stays as it is: a table with its cells in the wrong
 * place is worse than none. TeachApp's lib/pasted-text.ts follows the same rules when it shows a post;
 * change both together.
 */

type Cell = { node: Element; text: string };

const MAX_CELL = 90;
const MAX_COLUMNS = 8;

const BULLET = /^\s*[·•▪]/;
// The number a line starts with.
const NUMBER = /^(\d{1,2})[.)](?!\d)\s*\S/;
// An amount, a date, a count: what stands under a heading and is never one.
const VALUE = /^[₹$]?\s*[\d¼½¾⅓⅔]/;
const TOTAL = /^(grand )?total\b/i;
// How the first heading of a table of names and texts starts.
const FIRST_HEADING = /^(particulars?|category|post|event|important links?|subject|paper|stage|activity|document|exam)\b/i;

function isCell({ node, text }: Cell): boolean {
  if (node.querySelector("br, img")) return false;
  if (text.length > MAX_CELL || /[:!?]$/.test(text)) return false;
  // "Advertisement No." is a cell; a sentence is not.
  return !(text.endsWith(".") && text.split(" ").length > 4);
}

const rowsOf = (cells: Cell[], columns: number): Cell[][] =>
  Array.from({ length: cells.length / columns }, (_, n) => cells.slice(n * columns, (n + 1) * columns));

/** Whether the cells make sense in this many columns. */
function fits(cells: Cell[], columns: number): boolean {
  if (cells.length % columns || cells.length / columns < 3) return false;
  const [head, ...body] = rowsOf(cells, columns);
  if (head.some((cell) => !cell.text || VALUE.test(cell.text))) return false;
  if (new Set(head.map((cell) => cell.text)).size < columns) return false;
  if (body.some(([name]) => !name.text || VALUE.test(name.text))) return false;

  const rest = head.slice(1).map((_, n) =>
    body
      .filter(([name]) => !TOTAL.test(name.text))
      .map((row) => row[n + 1].text)
      .filter(Boolean)
  );
  if (columns === 2) return FIRST_HEADING.test(head[0].text) || rest[0].some((text) => VALUE.test(text));
  // More columns need each one to hold a single kind of thing, and one of them to show it.
  return (
    rest.every((column) => new Set(column.map((text) => VALUE.test(text))).size === 1) &&
    rest.some((column) => VALUE.test(column[0]) || (column.length > 1 && new Set(column).size === 1))
  );
}

function columnsOf(cells: Cell[]): number | null {
  if (cells.length < 6) return null;
  if (/^particulars?$/i.test(cells[0].text) && /^details?$/i.test(cells[1].text)) return cells.length % 2 ? null : 2;
  const found: number[] = [];
  for (let columns = 2; columns <= MAX_COLUMNS; columns++) if (fits(cells, columns)) found.push(columns);
  return found.length === 1 ? found[0] : null;
}

function replaceWith(cells: Cell[], html: string) {
  cells[0].node.insertAdjacentHTML("beforebegin", html);
  cells.forEach(({ node }) => node.remove());
}

function restoreTable(cells: Cell[]): boolean {
  const columns = columnsOf(cells);
  if (!columns) return false;
  const rows = rowsOf(cells, columns).map((row, n) => {
    const tag = n === 0 ? "th" : "td";
    return `<tr>${row.map(({ node }) => `<${tag}><p>${node.innerHTML}</p></${tag}>`).join("")}</tr>`;
  });
  replaceWith(cells, `<table><tbody>${rows.join("")}</tbody></table>`);
  return true;
}

/** Drops the bullet or number and the spaces around it, which Word keeps in elements of their own. */
function dropMarker(node: Element) {
  let left = node.textContent?.match(/^\s*(?:[·•▪]|\d{1,2}[.)])\s*/)?.[0].length ?? 0;
  const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (left > 0 && walker.nextNode()) {
    const text = walker.currentNode.nodeValue ?? "";
    walker.currentNode.nodeValue = text.slice(left);
    left -= text.length;
  }
}

function restoreList(tag: "ul" | "ol", items: Cell[]): boolean {
  if (!items.length) return false;
  items.forEach(({ node }) => dropMarker(node));
  replaceWith(items, `<${tag}>${items.map(({ node }) => `<li><p>${node.innerHTML}</p></li>`).join("")}</${tag}>`);
  return true;
}

/** The paragraphs from this one on that are numbered 1, 2, 3 and so on. */
function numberedFrom(cells: Cell[], start: number): Cell[] {
  let end = start;
  while (end < cells.length && Number(cells[end].text.match(NUMBER)?.[1]) === end - start + 1) end++;
  return cells.slice(start, end);
}

/** Works on paragraphs that directly follow each other. Tells whether it changed any. */
function restoreRun(paragraphs: Element[]): boolean {
  if (paragraphs.length < 2) return false;
  const all = paragraphs.map((node) => ({ node, text: (node.textContent ?? "").replace(/\s+/g, " ").trim() }));
  let changed = false;
  let cells: Cell[] = [];
  let bullets: Cell[] = [];
  const flush = () => {
    if (restoreTable(cells)) changed = true;
    if (restoreList("ul", bullets)) changed = true;
    cells = [];
    bullets = [];
  };
  for (let n = 0; n < all.length; n++) {
    const cell = all[n];
    const numbered = numberedFrom(all, n);
    if (numbered.length > 1) {
      flush();
      changed = restoreList("ol", numbered);
      n += numbered.length - 1;
      continue;
    }
    if (BULLET.test(cell.text)) {
      if (cells.length) flush();
      bullets.push(cell);
      continue;
    }
    if (bullets.length) flush();
    if (isCell(cell)) cells.push(cell);
    else flush();
  }
  flush();
  return changed;
}

/** For the browser: without a DOM the text comes back as it is. */
export function restorePastedText(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const parents = new Set<Element>();
  body.querySelectorAll("p").forEach((node) => {
    if (node.parentElement && !node.closest("table, li, blockquote")) parents.add(node.parentElement);
  });
  let changed = false;
  for (const parent of parents) {
    let run: Element[] = [];
    for (const child of [...Array.from(parent.children), null]) {
      if (child?.tagName === "P") {
        run.push(child);
        continue;
      }
      if (restoreRun(run)) changed = true;
      run = [];
    }
  }
  return changed ? body.innerHTML : html;
}