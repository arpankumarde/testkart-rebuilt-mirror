import { restorePastedText } from "./restorePastedText";

const lines = (...texts: string[]) => texts.map((text) => `<p>${text}</p>`).join("");

/** The text of each cell, row by row, for every table. */
const tablesIn = (html: string) =>
  Array.from(new DOMParser().parseFromString(html, "text/html").querySelectorAll("table")).map((table) =>
    Array.from(table.querySelectorAll("tr")).map((row) => Array.from(row.children).map((cell) => cell.textContent))
  );

describe("restorePastedText", () => {
  it("rebuilds a two-column table and keeps the formatting in its cells", () => {
    const html = restorePastedText(
      `<h2>Overview</h2>${lines("Particulars", "Details", "Organization", "Odisha Staff Selection Commission", "Total Vacancies", "<strong>294</strong>")}<h2>Next</h2>`
    );
    expect(tablesIn(html)).toEqual([
      [
        ["Particulars", "Details"],
        ["Organization", "Odisha Staff Selection Commission"],
        ["Total Vacancies", "294"],
      ],
    ]);
    expect(html).toContain("<strong>294</strong>");
    expect(html).toContain("<th>");
    expect(html.startsWith("<h2>Overview</h2><table>")).toBe(true);
    expect(html.endsWith("</table><h2>Next</h2>")).toBe(true);
  });

  it("works out six columns and stops at the sentence after the table", () => {
    const html = restorePastedText(
      lines(
        ...["Post / Department", "UR", "SEBC", "SC", "ST", "Total"],
        ...["JE Civil - Water Resources", "117", "28", "32", "37", "214"],
        ...["JE Civil - Civil", "41", "00", "16", "14", "71"],
        ...["Total", "158", "28", "48", "51", "285"],
        "Women reservation is included within the total vacancies."
      )
    );
    expect(tablesIn(html)[0].map((row) => row.length)).toEqual([6, 6, 6, 6]);
    expect(html.endsWith("</table><p>Women reservation is included within the total vacancies.</p>")).toBe(true);
  });

  it("keeps an empty cell in its place", () => {
    const html = restorePastedText(
      lines("Post Name", "Department", "Vacancies", "Junior Engineer", "Water Resources", "214", "Architect", "Chief Architect", "09", "Total", "", "223")
    );
    expect(tablesIn(html)[0][3]).toEqual(["Total", "", "223"]);
  });

  it("turns Word's bullet paragraphs into a list", () => {
    const word = (text: string) => `<p class="MsoListParagraph"><span>·<span>&nbsp;&nbsp; </span></span>${text}</p>`;
    expect(restorePastedText(word("Diploma in <b>Civil</b>") + word("Degree"))).toContain("Diploma in <b>Civil</b></p></li>");
    expect(restorePastedText(lines("·&nbsp;&nbsp; First", "·&nbsp;&nbsp; Second"))).toBe("<ul><li><p>First</p></li><li><p>Second</p></li></ul>");
  });

  it("turns lines numbered from 1 into a numbered list", () => {
    expect(restorePastedText(lines("Follow these steps.", "1.&nbsp;&nbsp; Visit <b>the site</b>.", "2.&nbsp; Pay ₹500.", "Keep a copy."))).toBe(
      "<p>Follow these steps.</p><ol><li><p>Visit <b>the site</b>.</p></li><li><p>Pay ₹500.</p></li></ol><p>Keep a copy.</p>"
    );
    const word = (mark: string, text: string) => `<p class="MsoListParagraph"><span>${mark}<span>&nbsp;&nbsp; </span></span>${text}</p>`;
    const html = restorePastedText(word("1.", "10 questions") + word("2.", "Submit"));
    expect(new DOMParser().parseFromString(html, "text/html").querySelector("ol")?.textContent).toBe("10 questionsSubmit");
  });

  it("leaves ordinary text, real tables and unclear cells as they are", () => {
    for (const html of [
      lines("0.25 mark for each wrong answer", "1.5 marks for each right answer", "2. The second rule only", "4. The fourth rule"),
      lines("The exam has two papers and a certificate check.", "Candidates should read the full notice before they apply."),
      "<table><tbody><tr><td><p>Particulars</p><p>Details</p><p>A</p><p>B</p><p>C</p><p>D</p></td></tr></tbody></table>",
      lines("Particulars", "Details", "Organization", "OSSC", "Total Vacancies"),
      lines("Bhubaneswar", "Cuttack", "Puri", "Rourkela", "Sambalpur", "Balasore"),
    ]) {
      expect(restorePastedText(html)).toBe(html);
    }
  });
});