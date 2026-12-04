import { formatDate, formatMonthYear } from "@/lib/dateFormat";
import type { StatusTone } from "@/lib/statusTone";

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_SOON_DAYS = 30;

/** Placeholder values the Excel imports use for "nothing here". */
const BLANK_VALUES = new Set(["", "-", "--", "N/A", "NA", "NIL", "NONE"]);

/** True when a field holds nothing worth showing (empty, "-", "N/A"...). */
export function isBlankValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== "string") return false;
  return BLANK_VALUES.has(value.trim().toUpperCase());
}

/**
 * Screen-only casing for text the imports stored in capitals, e.g.
 * "48 MEMORY CRESCENT, WYNDHAM VALE" -> "48 Memory Crescent, Wyndham Vale".
 * Text that already has lowercase letters is left alone, and the stored value
 * (which the A3 print uses) never changes.
 */
export function toDisplayCase(text?: string): string {
  const value = text?.trim() ?? "";
  if (!value || /[a-z]/.test(value)) return value;
  // Words split on spaces and punctuation; separators are kept as they were.
  return value.replace(/[A-Z0-9'&.]+/g, (word) => {
    if (/\d/.test(word) || KEEP_UPPERCASE.has(word)) return word;
    return word.charAt(0) + word.slice(1).toLowerCase();
  });
}

/**
 * Acronyms and codes that stay in capitals when toDisplayCase softens text.
 * Words containing a digit (WYDV6, D7, HB76) are kept automatically.
 */
const KEEP_UPPERCASE = new Set([
  "AC", "ASE", "BA", "BH", "AH", "CFA", "CO", "EWIS", "FCV", "FIP", "FRV", "GP", "HAZMAT",
  "ID", "LPG", "MCV", "NDIS", "PV", "RAAF", "RSL", "SES", "TAFE", "UN", "VESDA", "YMCA",
]);

export type DisplayRow<V> = { label: string; value?: V };

/** Drops rows with nothing to show, so empty fields don't take a line each. */
export function withoutBlankRows<V>(rows: Array<DisplayRow<V>>): Array<DisplayRow<V>> {
  return rows.filter((row) => !isBlankValue(row.value));
}

/**
 * Joins rows that share the same text into one row, e.g. five escalation rows
 * that all say "MAIN ENTRANCE CARPARK" become one "Pumpers / Tankers, Aerials,
 * ..." row. Blank rows are dropped; the first row of each group keeps its place.
 */
export function mergeRowsWithSameValue(
  rows: Array<DisplayRow<string>>,
): Array<{ label: string; value: string }> {
  const groups: Array<{ labels: string[]; value: string; key: string }> = [];
  for (const row of withoutBlankRows(rows)) {
    const value = row.value!.trim();
    const key = value.replace(/\s+/g, " ").toUpperCase();
    const existing = groups.find((g) => g.key === key);
    if (existing) existing.labels.push(row.label);
    else groups.push({ labels: [row.label], value, key });
  }
  return groups.map((g) => ({ label: g.labels.join(", "), value: g.value }));
}

export type ReviewNotice = {
  kind: "overdue" | "due_soon";
  tone: StatusTone;
  /** For a list card, e.g. "Review overdue". */
  short: string;
  /** For the pre-plan header, e.g. "Overdue since Feb 2025". */
  long: string;
};

/**
 * What to say about a plan's review, or null when there is nothing to flag.
 * A plan that is in date, or has no review date, shows nothing.
 */
export function getReviewNotice(reviewDate: number | undefined, nowMs: number): ReviewNotice | null {
  if (!reviewDate) return null;
  if (reviewDate < nowMs) {
    return {
      kind: "overdue",
      tone: "danger",
      short: "Review overdue",
      long: `Overdue since ${formatMonthYear(reviewDate)}`,
    };
  }
  if (reviewDate <= nowMs + DUE_SOON_DAYS * DAY_MS) {
    const days = Math.ceil((reviewDate - nowMs) / DAY_MS);
    const short =
      days <= 0 ? "Review due today" : days === 1 ? "Review due tomorrow" : `Review due in ${days} days`;
    return { kind: "due_soon", tone: "warning", short, long: `Review due ${formatDate(reviewDate)}` };
  }
  return null;
}
