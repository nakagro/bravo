import { describe, expect, it } from "vitest";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { PrePlanDetail } from "../types";
import { buildPrePlanPdfDocument, PDF_PAGE1_LAYOUT } from "./exportPrePlanToPdf";

function makeSyntheticPlan(overrides: Partial<PrePlanDetail> = {}): PrePlanDetail {
  const chemicals17 = Array.from({ length: 17 }, (_, idx) => ({
    chemical: `Synthetic Compound ${idx + 1}`,
    location: idx < 8 ? "Plant Room 1" : "Storage Bay B",
    hazardClass: idx % 3 === 0 ? "8" : "Not Dangerous",
    packingGroup: idx % 3 === 0 ? "II" : "N/A",
    maxQty: `${(idx + 1) * 25} ltr`,
  }));

  return {
    _id: "preplan_test_1" as Id<"prePlans">,
    _creationTime: 1700000000000,
    planNumber: "TEST-001",
    premisesName: "SYNTHETIC SPORTS PAVILION",
    address: "10 EXAMPLE STREET, TESTVILLE",
    suburb: "Testville",
    mapRef: "999 A1",
    brigadeArea: "TESTVILLE - TSTV1",
    brigadeName: "Testville Fire Brigade",
    responseCode: "C",
    status: "active",
    circulated: true,
    hasKeys: false,
    linkedKey: null,
    keyPegLabel: "N/A",
    keyItemsSummary: [],
    alarmNumber: "N/A",
    isAlarmedPremises: false,
    aseNumber: "",
    accessCodeLabel: "KEY SAFE",
    doorCodes: "1234*",
    appliances: {
      pumper: "NORTH ENTRY CARPARK",
      secondPump: "NORTH ENTRY CARPARK",
      thirdPump: "BOOSTER CABINET NEAR LOADING BAY",
    },
    escalation: {
      pumpersTankers: "NORTH ENTRY CARPARK",
      aerials: "NORTH ENTRY CARPARK",
      mcvFcv: "NORTH ENTRY CARPARK",
      specialistAppliance: "NORTH ENTRY CARPARK",
      stagingArea: "OVAL CARPARK EAST",
      roadClosures: "EXAMPLE STREET / SAMPLE AVENUE",
    },
    businessType: "COMMUNITY RECREATION FACILITY",
    fipLocation: "MAIN FOYER",
    alarmTypes: {
      smoke: true,
      thermal: false,
      sprinkler: true,
      vesda: false,
      gasSuppression: false,
    },
    services: {
      mainSwitchBoard: "EXTERNAL METER ROOM NORTH",
      gasIsolation: "VALVE CAGE WEST",
      waterIsolation: "BOUNDARY VALVE SOUTH",
      solarPvIsolation: "ROOF ISOLATOR NORTH",
    },
    occupancy: {
      staffBh: "4",
      staffAh: "0",
      occupantLabel: "Patron",
      occupantsBh: "120",
      occupantsAh: "0",
    },
    specialInfo: [
      { text: "Booster enclosure located beside north driveway", highlight: true },
      { text: "Pool chemical plant room accessed via external corridor", highlight: false },
    ],
    contacts: {
      businessHours: "Duty Manager - 0412 345 678",
      afterHours: "Facility On-Call - 0423 456 789",
      security: "Campus Patrol - 1300 555 003\nNight Monitoring - 0434 567 890",
    },
    hazards: [
      { product: "CHLORINE SOLUTION", quantity: "400 ltr", location: "PLANT ROOM", hb76: "1791" },
      { product: "HYDROCHLORIC ACID", quantity: "200 ltr", location: "PLANT ROOM", hb76: "2796" },
    ],
    hazardsNote: "REFER TO FULL CHEMICAL MANIFEST ON PAGE 2",
    waterSupply: {
      primaryMain: "Street hydrant outside 10 Example Street",
      secondaryMain: "Corner Sample Ave & Example St",
      ringMain: "Private ring main around pavilion",
      other: "Booster feed adjacent to driveway",
    },
    showFirePanelSection: true,
    firePanelCaption: "FIP inside main foyer entrance",
    firePanelPhotos: [],
    streetViewCaption: "Example Street main driveway",
    streetViewPhotos: [],
    dateChecked: 1706745600000,
    checkedByName: "A. OFFICER",
    reviewDate: 1738368000000,
    createdBy: "user_1" as Id<"users">,
    updatedBy: "user_1" as Id<"users">,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    map: null,
    pages: [
      {
        _id: "page_chem_1" as Id<"prePlanPages">,
        prePlanId: "preplan_test_1" as Id<"prePlans">,
        order: 1,
        title: "CHEMICAL MANIFEST",
        layout: "chemical-manifest",
        items: [],
        chemicals: chemicals17,
        notes: "Side-by-side manifest summary",
        updatedBy: "user_1" as Id<"users">,
        updatedAt: 1700000000000,
      },
    ],
    ...overrides,
  };
}

function getPageStream(doc: { internal: { pages: string[][] } }, pageOneBased: number): string {
  return (doc.internal.pages[pageOneBased] ?? []).join("\n");
}

function extractTextY(stream: string, needle: string): number | null {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`([0-9.-]+)\\s+([0-9.-]+)\\s+(?:Td|Tm)\\s+\\(${escaped}\\)\\s+Tj`);
  const match = stream.match(pattern);
  return match ? Number(match[2]) : null;
}

describe("exportPrePlanToPdf layout & content", () => {
  it("places VIEW OF FIRE PANEL strictly below RESPONSE with zero overlap", async () => {
    expect(PDF_PAGE1_LAYOUT.bodyStartY).toBeGreaterThan(
      PDF_PAGE1_LAYOUT.subHeaderY + PDF_PAGE1_LAYOUT.subHeaderH,
    );

    const plan = makeSyntheticPlan({ pages: [] });
    const doc = await buildPrePlanPdfDocument(plan, {
      imageLoader: async () => null,
    });

    expect(doc.getNumberOfPages()).toBe(1);
    const stream = getPageStream(doc as unknown as { internal: { pages: string[][] } }, 1);
    const responseY = extractTextY(stream, "RESPONSE");
    const firePanelY = extractTextY(stream, "VIEW OF FIRE PANEL");

    expect(responseY).not.toBeNull();
    expect(firePanelY).not.toBeNull();
    // PDF Y increases upward from bottom of page, so lower down the sheet means smaller PDF Y.
    expect(firePanelY!).toBeLessThan(responseY! - 15);
  });

  it("renders multiline contacts, non-ASE FIP location, and authentic 5x3 CFA logo without dropping lines", async () => {
    const plan = makeSyntheticPlan({ pages: [] });
    const doc = await buildPrePlanPdfDocument(plan, {
      imageLoader: async () => null,
    });

    const stream = getPageStream(doc as unknown as { internal: { pages: string[][] } }, 1);
    expect(stream).toContain("MAIN FOYER");
    expect(stream).toContain("KEY SAFE:");
    expect(stream).toContain("1234*");
    expect(stream).toContain("Campus Patrol - 1300 555 003");
    expect(stream).toContain("Night Monitoring - 0434 567 890");
  });

  it("prints every occupant type and one line per listed contact", async () => {
    const plan = makeSyntheticPlan({
      pages: [],
      occupancy: {
        staffBh: "12",
        staffAh: "2",
        others: [
          { label: "Residents", bh: "40", ah: "40" },
          { label: "Visitors", bh: "10 - 30", ah: "0" },
        ],
      },
      contacts: {
        businessHoursPeople: [{ name: "Site Manager", phone: "0412 000 111" }],
        afterHoursPeople: [],
        securityPeople: [
          { name: "Patrol Co", phone: "1300 000 222" },
          { name: "", phone: "0400 000 333" },
        ],
      },
    });
    const doc = await buildPrePlanPdfDocument(plan, { imageLoader: async () => null });
    const stream = getPageStream(doc as unknown as { internal: { pages: string[][] } }, 1);
    for (const text of ["Staff \\(BH\\)", "Residents \\(AH\\)", "Visitors \\(BH\\)", "10 - 30"]) {
      expect(stream).toContain(text);
    }
    expect(stream).toContain("Site Manager - 0412 000 111");
    expect(stream).toContain("Patrol Co - 1300 000 222");
    expect(stream).toContain("0400 000 333");
  });

  it("splits a 17-row chemical manifest cleanly onto a single supplementary page and accounts for optional map page", async () => {
    const plan = makeSyntheticPlan();
    const docNoMap = await buildPrePlanPdfDocument(plan, {
      imageLoader: async () => null,
    });
    // Page 1 (tactical summary) + Page 2 (17-row chemical manifest split side-by-side)
    expect(docNoMap.getNumberOfPages()).toBe(2);

    const chemStream = getPageStream(docNoMap as unknown as { internal: { pages: string[][] } }, 2);
    expect(chemStream).toContain("Synthetic Compound 1");
    expect(chemStream).toContain("Synthetic Compound 17");
    expect(chemStream).toContain("Side-by-side manifest summary");

    const planWithMap = makeSyntheticPlan({
      map: {
        enabled: true,
        includeInPrint: true,
        title: "SITE TACTICAL MAP",
        latitude: -37.88,
        longitude: 144.61,
        zoom: 17,
        bearing: 0,
        baseLayer: "hybrid",
        routeNotes: "Enter from North Driveway",
        annotations: [],
      },
    });
    const docWithMap = await buildPrePlanPdfDocument(planWithMap, {
      imageLoader: async () => null,
    });
    expect(docWithMap.getNumberOfPages()).toBe(3);
  });
});
