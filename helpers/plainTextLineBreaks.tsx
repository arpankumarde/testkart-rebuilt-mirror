const BLOCK_TAG = /<\/?(address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|h[1-6]|hr|li|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)(?=[\s/>])/i;
const TAG = /(<[a-zA-Z/!](?:"[^"]*"|'[^']*'|[^'">])*>)/;

/**
 * Questions typed or bulk uploaded as plain text mark lines with "\n", which HTML
 * collapses into one paragraph. Turns those into <br> when the content has no
 * block markup of its own; newlines inside tag attributes are left alone.
 */
export function plainTextLineBreaks(html: string): string {
  const text = html.trim();
  if (!text.includes("\n") || BLOCK_TAG.test(text)) return html;
  return text
    .split(TAG)
    .map((part, index) => (index % 2 ? part : part.replace(/\r?\n/g, "<br>")))
    .join("");
}