import type {
  PrePlanContactPerson,
  PrePlanContacts,
  PrePlanOccupancy,
  PrePlanOccupant,
} from "../types";
import { parseContactEntries } from "./phoneLinks";

export type ContactGroup = "businessHours" | "afterHours" | "security";

export const CONTACT_GROUPS: Array<{ key: ContactGroup; label: string }> = [
  { key: "businessHours", label: "Business Hours" },
  { key: "afterHours", label: "After Hours" },
  { key: "security", label: "Security" },
];

const PEOPLE_KEY = {
  businessHours: "businessHoursPeople",
  afterHours: "afterHoursPeople",
  security: "securityPeople",
} as const satisfies Record<ContactGroup, keyof PrePlanContacts>;

const isFilled = (value?: string) => (value ?? "").trim().length > 0;

/**
 * Occupant types besides staff. Older plans held a single type in
 * occupantLabel/occupantsBh/occupantsAh; that becomes a one-item list.
 */
export function occupantTypes(occupancy: PrePlanOccupancy): PrePlanOccupant[] {
  if (occupancy.others) return occupancy.others;
  const { occupantLabel, occupantsBh, occupantsAh } = occupancy;
  if (!isFilled(occupantsBh) && !isFilled(occupantsAh)) return [];
  return [{ label: occupantLabel?.trim() || "Client", bh: occupantsBh ?? "", ah: occupantsAh ?? "" }];
}

/**
 * The people in one contact group. Older plans held free text, one
 * "Name - number" per line; each number there becomes its own person.
 */
export function contactPeople(contacts: PrePlanContacts, group: ContactGroup): PrePlanContactPerson[] {
  const list = contacts[PEOPLE_KEY[group]];
  if (list) return list;
  return parseContactEntries(contacts[group]).flatMap((entry) =>
    entry.phones.length === 0
      ? [{ name: entry.name, phone: "" }]
      : entry.phones.map((phone) => ({ name: entry.name, phone: phone.label })),
  );
}

/** "Name - number" per line, for the A3 print and PDF. */
export function formatContactLines(people: PrePlanContactPerson[]): string {
  return people
    .map((p) => [p.name.trim(), p.phone.trim()].filter(Boolean).join(" - "))
    .filter(Boolean)
    .join("\n");
}

/** A `tel:` link for a typed number, or undefined when it has no digits. */
export function phoneHref(phone: string): string | undefined {
  const dialable = phone.replace(/[^\d+]/g, "");
  return /\d/.test(dialable) ? `tel:${dialable}` : undefined;
}

/** The editor's working copy: staff plus a list of other occupant types. */
export function toEditableOccupancy(occupancy: PrePlanOccupancy): PrePlanOccupancy {
  return { staffBh: occupancy.staffBh, staffAh: occupancy.staffAh, others: occupantTypes(occupancy) };
}

/** The editor's working copy: a list per group, no legacy text. */
export function toEditableContacts(contacts: PrePlanContacts): PrePlanContacts {
  return {
    businessHoursPeople: contactPeople(contacts, "businessHours"),
    afterHoursPeople: contactPeople(contacts, "afterHours"),
    securityPeople: contactPeople(contacts, "security"),
  };
}

/** Trimmed, with empty rows dropped, ready to save. */
export function cleanOccupancy(occupancy: PrePlanOccupancy): PrePlanOccupancy {
  return {
    staffBh: occupancy.staffBh.trim(),
    staffAh: occupancy.staffAh.trim(),
    others: occupantTypes(occupancy)
      .map((o) => ({ label: o.label.trim(), bh: o.bh.trim(), ah: o.ah.trim() }))
      .filter((o) => o.label || o.bh || o.ah),
  };
}

/** Trimmed, with empty rows dropped, ready to save. */
export function cleanContacts(contacts: PrePlanContacts): PrePlanContacts {
  const clean = (group: ContactGroup) =>
    contactPeople(contacts, group)
      .map((p) => ({ name: p.name.trim(), phone: p.phone.trim() }))
      .filter((p) => p.name || p.phone);
  return {
    businessHoursPeople: clean("businessHours"),
    afterHoursPeople: clean("afterHours"),
    securityPeople: clean("security"),
  };
}

export function contactPeopleKey(group: ContactGroup) {
  return PEOPLE_KEY[group];
}
