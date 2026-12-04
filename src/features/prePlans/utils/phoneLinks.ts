export type ContactTextSegment =
  | { kind: "text"; value: string }
  | { kind: "phone"; label: string; href: string };

const AU_PHONE_REGEX =
  /(?:\+61\s?(?:4\d{2}[\s-]?\d{3}[\s-]?\d{3}|[2378][\s-]?\d{4}[\s-]?\d{4})|\(0[2378]\)\s?\d{4}[\s-]?\d{4}|\b(?:04\d{2}[\s-]?\d{3}[\s-]?\d{3}|0[2378][\s-]?\d{4}[\s-]?\d{4}|(?:1300|1800)[\s-]?\d{3}[\s-]?\d{3}))\b/g;

/**
 * Splits a multi-line contact string into plain text runs and dialable AU phone segments
 * so mobile browsers can keep numbers unbroken and offer one-tap calling.
 */
export function splitContactPhoneLinks(text: string): ContactTextSegment[] {
  if (!text) return [];
  const regex = new RegExp(AU_PHONE_REGEX.source, "g");
  const segments: ContactTextSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(regex)) {
    const start = match.index ?? 0;
    const raw = match[0];
    if (start > cursor) {
      segments.push({ kind: "text", value: text.slice(cursor, start) });
    }
    const dialable = raw.replace(/[^\d+]/g, "");
    segments.push({
      kind: "phone",
      label: raw,
      href: `tel:${dialable}`,
    });
    cursor = start + raw.length;
  }

  if (cursor < text.length) {
    segments.push({ kind: "text", value: text.slice(cursor) });
  }
  return segments;
}

export type ContactEntry = {
  /** Who to call, e.g. "Centre Manager"; empty when the line is only a number. */
  name: string;
  phones: Array<{ label: string; href: string }>;
};

/**
 * One entry per line of a contact field, with the phone numbers pulled out so
 * they can be shown as call buttons: "Barwon Security - 1300 656 660" becomes
 * { name: "Barwon Security", phones: [1300 656 660] }.
 */
export function parseContactEntries(text?: string): ContactEntry[] {
  if (!text?.trim()) return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const segments = splitContactPhoneLinks(line);
      const phones = segments.flatMap((s) => (s.kind === "phone" ? [{ label: s.label, href: s.href }] : []));
      const name = segments
        .flatMap((s) => (s.kind === "text" ? [s.value] : []))
        .join(" ")
        .replace(/\s+/g, " ")
        .replace(/^[\s\-–:,/|]+|[\s\-–:,/|]+$/g, "")
        .trim();
      return { name, phones };
    });
}
