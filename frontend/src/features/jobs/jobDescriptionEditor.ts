export type MarkdownFormat = "bold" | "italic" | "heading" | "bulletList" | "numberedList";

export interface MarkdownEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function wrapSelection(value: string, start: number, end: number, prefix: string, suffix: string, fallback: string): MarkdownEdit {
  const selected = value.slice(start, end) || fallback;
  return {
    value: `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`,
    selectionStart: start + prefix.length,
    selectionEnd: start + prefix.length + selected.length,
  };
}

export function applyMarkdownFormat(value: string, start: number, end: number, format: MarkdownFormat): MarkdownEdit {
  if (format === "bold") return wrapSelection(value, start, end, "**", "**", "important text");
  if (format === "italic") return wrapSelection(value, start, end, "_", "_", "emphasized text");

  const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const lineEndIndex = value.indexOf("\n", end);
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
  const selectedLines = value.slice(lineStart, lineEnd) || (format === "heading" ? "Heading" : "List item");

  if (format === "heading") {
    const isHeading = selectedLines.startsWith("## ");
    const replacement = isHeading ? selectedLines.slice(3) : `## ${selectedLines}`;
    const adjustment = isHeading ? -3 : 3;
    return {
      value: `${value.slice(0, lineStart)}${replacement}${value.slice(lineEnd)}`,
      selectionStart: Math.max(lineStart, start + adjustment),
      selectionEnd: Math.max(lineStart, end + adjustment),
    };
  }

  const lines = selectedLines.split("\n");
  const replacement = lines.map((line, index) => format === "bulletList" ? `- ${line.replace(/^-\s*/, "")}` : `${index + 1}. ${line.replace(/^\d+\.\s*/, "")}`).join("\n");
  return {
    value: `${value.slice(0, lineStart)}${replacement}${value.slice(lineEnd)}`,
    selectionStart: lineStart,
    selectionEnd: lineStart + replacement.length,
  };
}
