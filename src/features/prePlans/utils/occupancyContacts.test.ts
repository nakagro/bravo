import { describe, expect, it } from "vitest";
import {
  cleanContacts,
  cleanOccupancy,
  contactPeople,
  formatContactLines,
  occupantTypes,
  phoneHref,
  toEditableContacts,
} from "./occupancyContacts";

describe("occupantTypes", () => {
  it("reads the list when there is one", () => {
    expect(
      occupantTypes({ staffBh: "2", staffAh: "0", others: [{ label: "Students", bh: "400", ah: "0" }] }),
    ).toEqual([{ label: "Students", bh: "400", ah: "0" }]);
  });

  it("turns the single legacy occupant type into a list", () => {
    expect(
      occupantTypes({ staffBh: "2", staffAh: "0", occupantLabel: "Customer", occupantsBh: "5 - 20", occupantsAh: "0" }),
    ).toEqual([{ label: "Customer", bh: "5 - 20", ah: "0" }]);
  });

  it("drops a legacy occupant type with no counts", () => {
    expect(occupantTypes({ staffBh: "2", staffAh: "0", occupantLabel: "Client", occupantsBh: "", occupantsAh: "" })).toEqual([]);
  });
});

describe("contactPeople", () => {
  it("splits legacy text into one person per number", () => {
    expect(
      contactPeople(
        { security: "Patrol Co - 1300 000 222\nNight Desk - 0400 000 333", businessHours: "", afterHours: "" },
        "security",
      ),
    ).toEqual([
      { name: "Patrol Co", phone: "1300 000 222" },
      { name: "Night Desk", phone: "0400 000 333" },
    ]);
  });

  it("prefers the list over legacy text", () => {
    expect(
      contactPeople({ security: "Old - 0400 000 000", securityPeople: [{ name: "New", phone: "0411 111 111" }] }, "security"),
    ).toEqual([{ name: "New", phone: "0411 111 111" }]);
  });
});

describe("saving", () => {
  it("converts legacy fields and drops blank rows", () => {
    expect(
      cleanOccupancy({
        staffBh: " 2 ",
        staffAh: "0",
        others: [
          { label: "Customer", bh: "5", ah: "0" },
          { label: "", bh: "", ah: "" },
        ],
      }),
    ).toEqual({ staffBh: "2", staffAh: "0", others: [{ label: "Customer", bh: "5", ah: "0" }] });

    const editable = toEditableContacts({ businessHours: "Manager - 0412 000 111", afterHours: "", security: "" });
    expect(
      cleanContacts({ ...editable, afterHoursPeople: [{ name: " ", phone: "" }] }),
    ).toEqual({
      businessHoursPeople: [{ name: "Manager", phone: "0412 000 111" }],
      afterHoursPeople: [],
      securityPeople: [],
    });
  });
});

describe("formatting", () => {
  it("prints name and number on one line, skipping missing parts", () => {
    expect(
      formatContactLines([
        { name: "Manager", phone: "0412 000 111" },
        { name: "", phone: "0400 000 333" },
        { name: "Front desk", phone: "" },
      ]),
    ).toBe("Manager - 0412 000 111\n0400 000 333\nFront desk");
  });

  it("makes a tel link only from a number with digits", () => {
    expect(phoneHref("(03) 9000 0000")).toBe("tel:0390000000");
    expect(phoneHref("+61 412 000 111")).toBe("tel:+61412000111");
    expect(phoneHref("TBC")).toBeUndefined();
  });
});
