/**
 * Extracts a clean plain-text summary from a Markdown string (skipping headings
 * and stripping common Markdown syntax) for compact headers and OpenGraph tags.
 */
export function extractMarkdownSummary(
  markdown: string | null | undefined,
  maxLength = 220,
): string | null {
  if (!markdown) {
    return null;
  }

  const lines = markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith("#") &&
        !/^[-*_]{3,}$/.test(line) &&
        !/^!\[[^\]]*\]\([^)]*\)$/.test(line),
    );

  const firstParagraph = lines[0];
  if (!firstParagraph) {
    return null;
  }

  const plain = firstParagraph
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/[*_`~>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) {
    return null;
  }

  return plain.length > maxLength
    ? `${plain.slice(0, maxLength - 3)}...`
    : plain;
}
