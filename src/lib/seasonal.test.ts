import { describe, expect, it } from "vitest";
import { resolveSeason, seasonForDate } from "./seasonal";

const d = (m: number, day: number) => new Date(2026, m - 1, day, 12);

describe("seasonForDate", () => {
  it("is Christmas from 1 to 26 December", () => {
    expect(seasonForDate(d(12, 1))).toBe("christmas");
    expect(seasonForDate(d(12, 26))).toBe("christmas");
  });

  it("is nothing either side of the window", () => {
    expect(seasonForDate(d(11, 30))).toBeNull();
    expect(seasonForDate(d(12, 27))).toBeNull();
    expect(seasonForDate(d(6, 15))).toBeNull();
  });
});

describe("resolveSeason", () => {
  it("follows the date by default", () => {
    expect(resolveSeason({ date: d(12, 10), stored: null })).toBe("christmas");
  });

  it("shows nothing when the member switched touches off", () => {
    expect(resolveSeason({ date: d(12, 10), stored: "off", search: "?season=christmas" })).toBeNull();
  });

  it("previews a season from the URL outside production", () => {
    expect(resolveSeason({ date: d(6, 1), stored: null, search: "?season=christmas" })).toBe("christmas");
    expect(resolveSeason({ date: d(12, 10), stored: null, search: "?season=none" })).toBeNull();
  });

  it("ignores URL previews on production", () => {
    expect(resolveSeason({ date: d(6, 1), stored: null, search: "?season=christmas", production: true })).toBeNull();
  });
});
