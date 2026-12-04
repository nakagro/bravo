import { describe, expect, it } from "vitest";
import { splitContactPhoneLinks } from "./phoneLinks";

describe("splitContactPhoneLinks", () => {
  it("extracts AU mobile, 1300/1800, landline, and +61 numbers cleanly", () => {
    const input =
      "Duty Manager - 0412 345 678\nMonitoring - 1300 555 001\nOffice - (03) 9555 0100\nDirect - +61 423 456 789";
    const result = splitContactPhoneLinks(input);

    expect(result).toEqual([
      { kind: "text", value: "Duty Manager - " },
      { kind: "phone", label: "0412 345 678", href: "tel:0412345678" },
      { kind: "text", value: "\nMonitoring - " },
      { kind: "phone", label: "1300 555 001", href: "tel:1300555001" },
      { kind: "text", value: "\nOffice - " },
      { kind: "phone", label: "(03) 9555 0100", href: "tel:0395550100" },
      { kind: "text", value: "\nDirect - " },
      { kind: "phone", label: "+61 423 456 789", href: "tel:+61423456789" },
    ]);
  });

  it("ignores non-phone digits like dates, addresses, and HB76 codes", () => {
    const input = "Reviewed 1/02/2025 at 48 Example Street (HB76 1791)";
    const result = splitContactPhoneLinks(input);
    expect(result).toEqual([{ kind: "text", value: input }]);
  });

  it("returns an empty array for empty input", () => {
    expect(splitContactPhoneLinks("")).toEqual([]);
  });
});
