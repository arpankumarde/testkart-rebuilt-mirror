import { plainTextLineBreaks } from "./plainTextLineBreaks";

describe("plainTextLineBreaks", () => {
  it("keeps the lines of a plain text matching question", () => {
    expect(plainTextLineBreaks("List I:\nA. Memory\r\n\nB. Reflective\n")).toBe(
      "List I:<br>A. Memory<br><br>B. Reflective"
    );
  });

  it("breaks lines around inline formatting without touching tag attributes", () => {
    expect(plainTextLineBreaks('<b>x</b>\n<span data-latex="a\nb"></span>')).toBe(
      '<b>x</b><br><span data-latex="a\nb"></span>'
    );
  });

  it("leaves editor HTML and tables as they are", () => {
    const html = "<table>\n<tbody>\n<tr><td>A</td></tr>\n</tbody>\n</table>";
    expect(plainTextLineBreaks(html)).toBe(html);
    expect(plainTextLineBreaks("<p>a</p>\n<p>b</p>")).toBe("<p>a</p>\n<p>b</p>");
  });

  it("treats a bare less-than sign as text", () => {
    expect(plainTextLineBreaks("x < 5\ny > 2")).toBe("x < 5<br>y > 2");
  });
});