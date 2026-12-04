// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { openModules } from "./moduleFixtures.testing";

const modules = import.meta.glob("./**/*.ts");

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("moduleSettings", {
      moduleId: "prePlans",
      moduleName: "Pre-Plans",
      isEnabled: true,
      adminOnly: false,
      requiredRoles: [],
      minimumRank: "Probationary",
      updatedAt: Date.now(),
    });
    await ctx.db.insert("moduleSettings", {
      moduleId: "prePlansAdmin",
      moduleName: "Pre-Plans Admin",
      isEnabled: true,
      adminOnly: false,
      requiredRoles: [],
      minimumRank: "Lieutenant",
      updatedAt: Date.now(),
    });
    await openModules(ctx);
  });

  const ids = await t.run(async (ctx) => {
    const lieutenant = await ctx.db.insert("users", {
      firstName: "Jordan",
      lastName: "Ellis",
      email: "jordan@example.com",
      rank: "Lieutenant",
    });
    const firefighter = await ctx.db.insert("users", {
      firstName: "Sam",
      lastName: "Taylor",
      email: "sam@example.com",
      rank: "Firefighter",
    });
    const disabledOfficer = await ctx.db.insert("users", {
      firstName: "Casey",
      lastName: "Morgan",
      email: "casey@example.com",
      rank: "Captain",
      isAdmin: true,
      isDisabled: true,
    });
    const pendingUser = await ctx.db.insert("users", {
      firstName: "Taylor",
      lastName: "Reid",
      email: "taylor@example.com",
      rank: "Lieutenant",
      approvalStatus: "pending",
    });
    const keyId = await ctx.db.insert("keys", {
      pegNumber: "SMP #001",
      siteName: "Sample Community College",
      address: "100 Example Avenue, Sampletown",
      createdBy: lieutenant,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("keyItems", {
      keyId,
      type: "Key",
      description: "Main gate padlock key",
      createdBy: lieutenant,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("keyItems", {
      keyId,
      type: "Fob",
      description: "FIP cabinet access fob",
      createdBy: lieutenant,
      updatedAt: Date.now(),
    });

    const storageA = await ctx.storage.store(new Blob(["photo-a"], { type: "image/png" }));
    const storageB = await ctx.storage.store(new Blob(["photo-b"], { type: "image/png" }));
    const storageMap = await ctx.storage.store(new Blob(["map-png"], { type: "image/png" }));
    const storagePage = await ctx.storage.store(new Blob(["page-plan"], { type: "image/png" }));

    return {
      lieutenant,
      firefighter,
      disabledOfficer,
      pendingUser,
      keyId,
      storageA,
      storageB,
      storageMap,
      storagePage,
    };
  });

  return {
    t,
    ids,
    asOfficer: t.withIdentity({ subject: ids.lieutenant }),
    asMember: t.withIdentity({ subject: ids.firefighter }),
    asDisabled: t.withIdentity({ subject: ids.disabledOfficer }),
    asPending: t.withIdentity({ subject: ids.pendingUser }),
  };
}

function buildSampleInput(overrides: Record<string, unknown> = {}) {
  return {
    planNumber: "001",
    premisesName: "Sample Community College",
    address: "100 Example Avenue, Sampletown",
    suburb: "Sampletown",
    mapRef: "204 E6",
    brigadeArea: "SAMPLETON - SMP1",
    brigadeName: "Sampleton",
    responseCode: "C",
    status: "active" as const,
    circulated: true,
    hasKeys: true,
    keyPegLabel: "SMP #001",
    keyItemsSummary: ["KEY", "FOB"],
    alarmNumber: "SMP0001",
    isAlarmedPremises: true,
    aseNumber: "ASE_3000000001",
    accessCodeLabel: "DOOR CODES" as const,
    doorCodes: "1234*",
    appliances: {
      pumper: "MAIN CARPARK",
      secondPump: "MAIN CARPARK",
      thirdPump: "BOOSTER POINT ON EXAMPLE AVE",
    },
    escalation: {
      pumpersTankers: "STAGE EXAMPLE AVE",
      aerials: "STAGE EXAMPLE AVE",
      mcvFcv: "STAGE EXAMPLE AVE",
      specialistAppliance: "STAGE EXAMPLE AVE",
      stagingArea: "EXAMPLE AVE CARPARK",
      roadClosures: "EXAMPLE AVE BETWEEN NORTH ST AND SOUTH ST",
    },
    businessType: "PRIMARY SCHOOL",
    fipLocation: "INSIDE MAIN ADMIN FOYER",
    alarmTypes: {
      smoke: true,
      thermal: false,
      sprinkler: true,
      vesda: false,
      gasSuppression: false,
    },
    services: {
      mainSwitchBoard: "PLANT ROOM EAST",
      gasIsolation: "NORTH BOUNDARY FENCE",
      waterIsolation: "MAIN DRIVEWAY GARDEN BED",
      solarPvIsolation: "INVERTER CUPBOARD A",
    },
    occupancy: {
      staffBh: "~75",
      staffAh: "0",
      occupantLabel: "Students",
      occupantsBh: "~450",
      occupantsAh: "0",
    },
    specialInfo: [
      { text: "2x 42,000L fire water tanks on southern boundary", highlight: true },
      { text: "After-hours gate lock uses Brigade master padlock", highlight: false },
    ],
    contacts: {
      businessHours: "Reception: 03 9000 0000",
      afterHours: "Facility Manager - 0412 345 678",
      security: "Example Security - 0423 456 789",
    },
    hazards: [
      {
        product: "HYDROCHLORIC ACID",
        quantity: "50 L",
        location: "SCIENCE STORE",
        hb76: "2796",
      },
    ],
    hazardsNote: "REFER TO CHEMICAL MANIFEST",
    waterSupply: {
      primaryMain: "On-site hydrants",
      secondaryMain: "Booster cabinet on Example Ave",
      ringMain: "NIL",
      other: "Street reticulated water main",
    },
    showFirePanelSection: true,
    firePanelCaption: "FIP inside main reception",
    firePanelPhotos: [],
    streetViewCaption: "Example Ave Main Entrance",
    streetViewPhotos: [],
    ...overrides,
  };
}

describe("prePlans access and CRUD", () => {
  it("enforces module read vs admin permissions across caller states", async () => {
    const { t, asOfficer, asMember, asDisabled, asPending } = await setup();

    const officerAccess = await asOfficer.query(api.modules.getAllModuleAccess, {});
    expect(officerAccess.prePlans).toBe(true);
    expect(officerAccess.prePlansAdmin).toBe(true);

    const memberAccess = await asMember.query(api.modules.getAllModuleAccess, {});
    expect(memberAccess.prePlans).toBe(true);
    expect(memberAccess.prePlansAdmin).toBe(false);

    // Unauthenticated, disabled, and pending callers get empty queries and rejected mutations
    for (const caller of [t, asDisabled, asPending]) {
      expect(await caller.query(api.prePlans.list, {})).toEqual([]);
      await expect(
        caller.mutation(api.prePlans.create, buildSampleInput()),
      ).rejects.toThrow();
    }

    // Firefighter (prePlans only) cannot create
    await expect(
      asMember.mutation(api.prePlans.create, buildSampleInput()),
    ).rejects.toThrow(/permission/i);

    const createdId = await asOfficer.mutation(api.prePlans.create, buildSampleInput());
    expect(createdId).toBeTruthy();

    // Firefighter can read list, get, and getAudit, but cannot mutate
    const listForMember = await asMember.query(api.prePlans.list, {});
    expect(listForMember).toHaveLength(1);
    expect(listForMember[0].premisesName).toBe("Sample Community College");

    const detailForMember = await asMember.query(api.prePlans.get, { id: createdId });
    expect(detailForMember?.premisesName).toBe("Sample Community College");

    await expect(
      asMember.mutation(api.prePlans.setStatus, { id: createdId, status: "archived" }),
    ).rejects.toThrow(/permission/i);
  });

  it("saves several occupant types and per-person contacts, capped per group", async () => {
    const { asOfficer } = await setup();
    const occupancy = {
      staffBh: "12",
      staffAh: "2",
      others: [
        { label: "Residents", bh: "40", ah: "40" },
        { label: "Visitors", bh: "10", ah: "0" },
        { label: "Contractors", bh: "4", ah: "0" },
      ],
    };
    const contacts = {
      businessHoursPeople: [{ name: "Site Manager", phone: "0412 000 111" }],
      afterHoursPeople: [],
      securityPeople: [{ name: "Patrol Co", phone: "1300 000 222" }],
    };
    const id = await asOfficer.mutation(api.prePlans.create, buildSampleInput({ occupancy, contacts }));
    const plan = await asOfficer.query(api.prePlans.get, { id });
    expect(plan?.occupancy).toEqual(occupancy);
    expect(plan?.contacts).toEqual(contacts);

    const tooMany = Array.from({ length: 7 }, (_, i) => ({ name: `Person ${i}`, phone: "0400 000 000" }));
    await expect(
      asOfficer.mutation(
        api.prePlans.create,
        buildSampleInput({ contacts: { ...contacts, securityPeople: tooMany } }),
      ),
    ).rejects.toThrow(/at most 6/);
  });

  it("supports linking keys, updating photos, tactical map, supplementary pages, reviews, filters, duplication, and cascading delete", async () => {
    const { asOfficer, asMember, ids } = await setup();
    const baseTime = Date.UTC(2026, 5, 1);

    const planId = await asOfficer.mutation(
      api.prePlans.create,
      buildSampleInput({
        linkedKeyId: ids.keyId,
        firePanelPhotos: [{ storageId: ids.storageA, caption: "Old panel view" }],
        dateChecked: baseTime - 365 * 24 * 60 * 60 * 1000,
        checkedByName: "J. ELLIS",
        reviewDate: baseTime - 5 * 24 * 60 * 60 * 1000, // 5 days overdue relative to baseTime
      }),
    );

    const detail = await asOfficer.query(api.prePlans.get, { id: planId });
    expect(detail?.linkedKey).toMatchObject({
      _id: ids.keyId,
      pegNumber: "SMP #001",
      siteName: "Sample Community College",
    });
    expect(detail?.linkedKey?.itemTypes).toEqual(expect.arrayContaining(["KEY", "FOB"]));
    expect(detail?.firePanelPhotos[0].url).toBeTruthy();

    // Test list filtering including overdue vs due_soon
    const overdueList = await asMember.query(api.prePlans.list, {
      reviewFilter: "overdue",
      nowMs: baseTime,
    });
    expect(overdueList.map((p) => p._id)).toEqual([planId]);

    const dueSoonEmpty = await asMember.query(api.prePlans.list, {
      reviewFilter: "due_soon",
      nowMs: baseTime,
    });
    expect(dueSoonEmpty).toEqual([]);

    // Update replaces photo storageA with storageB
    await asOfficer.mutation(
      api.prePlans.update,
      {
        ...buildSampleInput({
          linkedKeyId: ids.keyId,
          firePanelPhotos: [{ storageId: ids.storageB, caption: "New panel view" }],
          status: "needs_review",
        }),
        id: planId,
      },
    );

    // Save tactical map and verify annotation validation
    const mapId = await asOfficer.mutation(api.prePlans.saveMap, {
      prePlanId: planId,
      enabled: true,
      includeInPrint: true,
      title: "SITE ACCESS & HYDRANTS",
      latitude: -37.87186,
      longitude: 144.609538,
      zoom: 17.5,
      bearing: 15,
      baseLayer: "hybrid",
      routeNotes: "Approach from North St, 4 min from station",
      snapshotStorageId: ids.storageMap,
      annotations: [
        {
          id: "m1",
          kind: "marker",
          category: "fip",
          label: "FIP",
          notes: "Inside admin foyer",
          lng: 144.6095,
          lat: -37.8718,
        },
        {
          id: "l1",
          kind: "line",
          style: "truck_access",
          label: "Primary Access",
          coordinates: [
            { lng: 144.609, lat: -37.872 },
            { lng: 144.6095, lat: -37.8718 },
          ],
        },
      ],
    });
    expect(mapId).toBeTruthy();

    // Reject invalid > 100 annotations
    const tooManyAnnotations = Array.from({ length: 101 }, (_, idx) => ({
      id: `m-${idx}`,
      kind: "marker" as const,
      category: "hydrant" as const,
      label: `H${idx}`,
      lng: 144.6095,
      lat: -37.8718,
    }));
    await expect(
      asOfficer.mutation(api.prePlans.saveMap, {
        prePlanId: planId,
        enabled: true,
        includeInPrint: true,
        latitude: -37.87186,
        longitude: 144.609538,
        zoom: 17,
        bearing: 0,
        baseLayer: "satellite",
        annotations: tooManyAnnotations,
      }),
    ).rejects.toThrow(/100 annotations/);

    // Add 2 supplementary pages, reorder, update, then delete one
    const page1Id = await asOfficer.mutation(api.prePlans.addPage, {
      prePlanId: planId,
      title: "EVACUATION DIAGRAM",
      layout: "single",
      items: [{ id: "item-1", storageId: ids.storagePage, caption: "Ground Floor Plan" }],
    });
    const page2Id = await asOfficer.mutation(api.prePlans.addPage, {
      prePlanId: planId,
      title: "CHEMICAL MANIFEST & PLANT ROOM",
      layout: "chemical-manifest",
      items: [],
      chemicals: [
        {
          chemical: "Hydrochloric Acid",
          location: "Plant Room 1",
          hazardClass: "8",
          packingGroup: "II",
          maxQty: "200 L",
        },
      ],
      notes: "Bunded pallet inside rear store",
    });

    await asOfficer.mutation(api.prePlans.reorderPages, {
      prePlanId: planId,
      orderedPageIds: [page2Id, page1Id],
    });

    const afterPages = await asMember.query(api.prePlans.get, { id: planId });
    expect(afterPages?.pages.map((p) => p._id)).toEqual([page2Id, page1Id]);
    expect(afterPages?.map?.snapshotUrl).toBeTruthy();

    // Mark reviewed (transitions needs_review -> active and sets reviewDate within 30d window)
    await asOfficer.mutation(api.prePlans.markReviewed, {
      id: planId,
      dateChecked: baseTime,
      checkedByName: "J. ELLIS",
      checkedByUserId: ids.lieutenant,
      reviewDate: baseTime + 10 * 24 * 60 * 60 * 1000,
      circulated: true,
    });

    const dueSoonHit = await asMember.query(api.prePlans.list, {
      status: "active",
      reviewFilter: "due_soon",
      nowMs: baseTime,
      search: "Sample Community",
    });
    expect(dueSoonHit).toHaveLength(1);
    expect(dueSoonHit[0].hasMap).toBe(true);
    expect(dueSoonHit[0].pageCount).toBe(2);

    // Duplicate into a new draft without copying mutable photos
    const copyId = await asOfficer.mutation(api.prePlans.duplicate, { id: planId });
    const copyDetail = await asOfficer.query(api.prePlans.get, { id: copyId });
    expect(copyDetail?.status).toBe("draft");
    expect(copyDetail?.premisesName).toBe("Sample Community College (Copy)");
    expect(copyDetail?.firePanelPhotos).toEqual([]);
    expect(copyDetail?.map?.annotations).toHaveLength(2);
    expect(copyDetail?.map?.snapshotStorageId).toBeUndefined();

    // Audit trail captures actions
    const audit = await asMember.query(api.prePlans.getAudit, { prePlanId: planId });
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(["created", "updated", "map_updated", "page_added", "reviewed"]),
    );

    // Delete page + archive + cascade delete entire plan
    await asOfficer.mutation(api.prePlans.deletePage, { pageId: page1Id });
    await asOfficer.mutation(api.prePlans.setStatus, { id: planId, status: "archived" });
    await asOfficer.mutation(api.prePlans.remove, { id: planId });
    expect(await asMember.query(api.prePlans.get, { id: planId })).toBeNull();
    expect(await asMember.query(api.prePlans.getAudit, { prePlanId: planId })).toEqual([]);
  });

  it("imports pre-plan with supplementary pages and no map via internal mutation", async () => {
    const { t, asMember, ids } = await setup();

    const uploadUrl = await t.mutation(internal.prePlans.generateInternalUploadUrl, {});
    expect(typeof uploadUrl).toBe("string");

    const importedId = await t.mutation(internal.prePlans.importPrePlanInternal, {
      ...buildSampleInput({
        premisesName: "Sample Imported Hall",
        isAlarmedPremises: false,
        fipLocation: "Main Entrance",
        firePanelPhotos: [{ storageId: ids.storageA, caption: "Panel" }],
        streetViewPhotos: [{ storageId: ids.storageB }],
      }),
      actorUserId: ids.lieutenant,
      pages: [
        {
          title: "EVACUATION DIAGRAM",
          layout: "single",
          items: [{ id: "img-1", storageId: ids.storagePage, caption: "Ground Floor" }],
        },
      ],
    });

    const detail = await asMember.query(api.prePlans.get, { id: importedId });
    expect(detail?.premisesName).toBe("Sample Imported Hall");
    expect(detail?.fipLocation).toBe("Main Entrance");
    expect(detail?.map).toBeNull();
    expect(detail?.pages).toHaveLength(1);
    expect(detail?.pages[0].title).toBe("EVACUATION DIAGRAM");
    expect(detail?.pages[0].order).toBe(0);

    const audit = await asMember.query(api.prePlans.getAudit, { prePlanId: importedId });
    expect(audit[0]?.summary).toBe("Imported pre-plan for Sample Imported Hall");
  });
});
