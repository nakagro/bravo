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
