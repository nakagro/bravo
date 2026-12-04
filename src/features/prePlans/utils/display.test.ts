import { describe, expect, it } from "vitest";
import {
  getReviewNotice,
  isBlankValue,
  mergeRowsWithSameValue,
  toDisplayCase,
  withoutBlankRows,
} from "./display";

const DAY = 24 * 60 * 60 * 1000;
// 4 Dec 2026, midday Melbourne time.
const NOW = Date.UTC(2026, 11, 4, 1, 0, 0);

describe("isBlankValue", () => {
  it("treats empty and placeholder text as blank", () => {
    for (const v of [undefined, null, "", "  ", "-", "N/A", "n/a", "nil"]) {
      expect(isBlankValue(v)).toBe(true);
    }
  });
  it("keeps real values", () => {
    expect(isBlankValue("Main entrance")).toBe(false);
    expect(isBlankValue("0")).toBe(false);
  });
});

describe("toDisplayCase", () => {
  it("title-cases an all-capitals address", () => {
    expect(toDisplayCase("48 MEMORY CRESCENT, WYNDHAM VALE")).toBe("48 Memory Crescent, Wyndham Vale");
    expect(toDisplayCase("261-269 MCGRATH ROAD")).toBe("261-269 Mcgrath Road");
  });
  it("keeps codes and acronyms in capitals", () => {
    expect(toDisplayCase("WYNDHAM VALE - WYDV6")).toBe("Wyndham Vale - WYDV6");
    expect(toDisplayCase("NDIS RESIDENCE")).toBe("NDIS Residence");
    expect(toDisplayCase("FIP IN MAIN ENTRANCE, MCV ACCESS")).toBe("FIP In Main Entrance, MCV Access");
  });
  it("leaves text that already has lowercase alone", () => {
    expect(toDisplayCase("12 Boxer Drive, McGrath")).toBe("12 Boxer Drive, McGrath");
  });
  it("handles empty input", () => {
    expect(toDisplayCase(undefined)).toBe("");
  });
});

describe("withoutBlankRows", () => {
  it("drops rows with nothing to show", () => {
    const rows = withoutBlankRows([
      { label: "Primary Main", value: "Street mains" },
      { label: "Secondary Main", value: "-" },
      { label: "Ring Main", value: undefined },
    ]);
    expect(rows.map((r) => r.label)).toEqual(["Primary Main"]);
  });
});

describe("mergeRowsWithSameValue", () => {
  it("joins rows that say the same thing and keeps order", () => {
    const rows = mergeRowsWithSameValue([
      { label: "Pumpers / Tankers", value: "MAIN ENTRANCE CARPARK" },
      { label: "Aerials", value: "Main entrance  carpark" },
      { label: "MCV / FCV", value: "-" },
      { label: "Road Closures", value: "Memory Crescent" },
      { label: "Staging Area", value: "MAIN ENTRANCE CARPARK" },
    ]);
    expect(rows).toEqual([
      { label: "Pumpers / Tankers, Aerials, Staging Area", value: "MAIN ENTRANCE CARPARK" },
      { label: "Road Closures", value: "Memory Crescent" },
    ]);
  });
});

describe("getReviewNotice", () => {
  it("says nothing for a plan in date or with no review date", () => {
    expect(getReviewNotice(undefined, NOW)).toBeNull();
    expect(getReviewNotice(NOW + 90 * DAY, NOW)).toBeNull();
  });
  it("flags an overdue plan with the month it fell due", () => {
    const notice = getReviewNotice(Date.UTC(2025, 1, 2), NOW);
    expect(notice).toMatchObject({ kind: "overdue", tone: "danger", short: "Review overdue" });
    expect(notice?.long).toBe("Overdue since Feb 2025");
  });
  it("warns when a review is due within 30 days", () => {
    expect(getReviewNotice(NOW + 10 * DAY, NOW)).toMatchObject({
      kind: "due_soon",
      tone: "warning",
      short: "Review due in 10 days",
    });
    expect(getReviewNotice(NOW + 1 * DAY, NOW)?.short).toBe("Review due tomorrow");
  });
});
