import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { getModuleUser, requireModule } from "./lib/access";
import { isMemberAccount } from "./lib/accountType";
import {
  PRE_PLAN_MAX_ADDRESS,
  PRE_PLAN_MAX_CHEMICALS,
  PRE_PLAN_MAX_HAZARDS,
  PRE_PLAN_MAX_KEY_ITEMS,
  PRE_PLAN_MAX_MAP_ANNOTATIONS,
  PRE_PLAN_MAX_NAME,
  PRE_PLAN_MAX_PAGES,
  PRE_PLAN_MAX_PAGE_ITEMS,
  PRE_PLAN_MAX_PHOTOS_PER_SECTION,
  PRE_PLAN_MAX_SPECIAL_INFO,
  PRE_PLAN_MAX_OCCUPANT_TYPES,
  PRE_PLAN_MAX_CONTACTS_PER_GROUP,
  accessCodeLabelValidator,
  mapAnnotationValidator,
  mapBaseLayerValidator,
  prePlanAlarmTypesValidator,
  prePlanAppliancesValidator,
  prePlanAuditActionValidator,
  prePlanChemicalRowValidator,
  prePlanContactsValidator,
  prePlanEscalationValidator,
  prePlanHazardValidator,
  prePlanOccupancyValidator,
  prePlanPageItemValidator,
  prePlanPageLayoutValidator,
  prePlanPhotoValidator,
  prePlanServicesValidator,
  prePlanSpecialInfoItemValidator,
  prePlanStatusValidator,
  prePlanWaterSupplyValidator,
  type MapAnnotation,
  type PrePlanAuditAction,
  type PrePlanChemicalRow,
  type PrePlanPageItem,
  type PrePlanContacts,
  type PrePlanOccupancy,
  type PrePlanPhoto,
} from "./lib/prePlanValidators";

const MODULE_READ_ID = "prePlans";
const MODULE_ADMIN_ID = "prePlansAdmin";
const DUE_SOON_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_LIST_RESULTS = 250;
const MAX_AUDIT_RESULTS = 50;

function actorDisplayName(user: Doc<"users">): string {
  const full = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return full || user.name || user.email || "Unknown Member";
}

function cleanOptionalString(val: string | undefined): string | undefined {
  if (val === undefined) return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function safeDeleteStorage(ctx: MutationCtx, storageId: Id<"_storage">) {
  try {
    await ctx.storage.delete(storageId);
  } catch {
    // Missing or already-deleted blobs should not abort record updates.
  }
}

async function appendAudit(
  ctx: MutationCtx,
  args: {
    prePlanId: Id<"prePlans">;
    action: PrePlanAuditAction;
    actor: Doc<"users">;
    summary: string;
    createdAt: number;
  },
) {
  await ctx.db.insert("prePlanAudit", {
    prePlanId: args.prePlanId,
    action: args.action,
    actorId: args.actor._id,
    actorName: actorDisplayName(args.actor),
    summary: args.summary,
    createdAt: args.createdAt,
  });
}

function assertValidPrePlanPayload(args: {
  premisesName: string;
  address: string;
  keyItemsSummary?: string[];
  specialInfo: Array<{ text: string; highlight: boolean }>;
  occupancy: PrePlanOccupancy;
  contacts: PrePlanContacts;
  hazards: Array<{ product: string; quantity: string; location: string; hb76: string }>;
  firePanelPhotos: PrePlanPhoto[];
  streetViewPhotos: PrePlanPhoto[];
}) {
  const name = args.premisesName.trim();
  if (!name) throw new ConvexError("Premises name is required");
  if (name.length > PRE_PLAN_MAX_NAME) {
    throw new ConvexError(`Premises name must be ${PRE_PLAN_MAX_NAME} characters or fewer`);
  }

  const address = args.address.trim();
  if (!address) throw new ConvexError("Premises address is required");
  if (address.length > PRE_PLAN_MAX_ADDRESS) {
    throw new ConvexError(`Address must be ${PRE_PLAN_MAX_ADDRESS} characters or fewer`);
  }

  if (args.keyItemsSummary && args.keyItemsSummary.length > PRE_PLAN_MAX_KEY_ITEMS) {
    throw new ConvexError(`Key items summary can contain at most ${PRE_PLAN_MAX_KEY_ITEMS} lines`);
  }
  if (args.specialInfo.length > PRE_PLAN_MAX_SPECIAL_INFO) {
    throw new ConvexError(`Special info can contain at most ${PRE_PLAN_MAX_SPECIAL_INFO} entries`);
  }
  if ((args.occupancy.others?.length ?? 0) > PRE_PLAN_MAX_OCCUPANT_TYPES) {
    throw new ConvexError(`Occupancy can list at most ${PRE_PLAN_MAX_OCCUPANT_TYPES} occupant types`);
  }
  for (const people of [
    args.contacts.businessHoursPeople,
    args.contacts.afterHoursPeople,
    args.contacts.securityPeople,
  ]) {
    if ((people?.length ?? 0) > PRE_PLAN_MAX_CONTACTS_PER_GROUP) {
      throw new ConvexError(`Each contact group can list at most ${PRE_PLAN_MAX_CONTACTS_PER_GROUP} people`);
    }
  }
  if (args.hazards.length > PRE_PLAN_MAX_HAZARDS) {
    throw new ConvexError(`Hazards table can contain at most ${PRE_PLAN_MAX_HAZARDS} rows`);
  }
  if (args.firePanelPhotos.length > PRE_PLAN_MAX_PHOTOS_PER_SECTION) {
    throw new ConvexError(
      `Fire panel photos are limited to ${PRE_PLAN_MAX_PHOTOS_PER_SECTION} images`,
    );
  }
  if (args.streetViewPhotos.length > PRE_PLAN_MAX_PHOTOS_PER_SECTION) {
    throw new ConvexError(
      `Street view photos are limited to ${PRE_PLAN_MAX_PHOTOS_PER_SECTION} images`,
    );
  }
}

function assertValidCoord(lng: number, lat: number, context: string) {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new ConvexError(`Invalid latitude in ${context}`);
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new ConvexError(`Invalid longitude in ${context}`);
  }
}

function assertValidMapInput(args: {
  latitude: number;
  longitude: number;
  zoom: number;
  bearing: number;
  annotations: MapAnnotation[];
}) {
  assertValidCoord(args.longitude, args.latitude, "map center");
  if (!Number.isFinite(args.zoom) || args.zoom < 1 || args.zoom > 22) {
    throw new ConvexError("Map zoom must be between 1 and 22");
  }
  if (!Number.isFinite(args.bearing) || args.bearing < -360 || args.bearing > 360) {
    throw new ConvexError("Map bearing must be between -360 and 360 degrees");
  }
  if (args.annotations.length > PRE_PLAN_MAX_MAP_ANNOTATIONS) {
    throw new ConvexError(
      `Map can contain at most ${PRE_PLAN_MAX_MAP_ANNOTATIONS} annotations`,
    );
  }
  for (const annotation of args.annotations) {
    if (annotation.kind === "marker") {
      assertValidCoord(annotation.lng, annotation.lat, `marker "${annotation.label}"`);
    } else if (annotation.kind === "line") {
      if (annotation.coordinates.length < 2) {
        throw new ConvexError(`Line "${annotation.label}" must have at least 2 points`);
      }
      for (const pt of annotation.coordinates) {
        assertValidCoord(pt.lng, pt.lat, `line "${annotation.label}"`);
      }
    } else {
      if (annotation.coordinates.length < 3) {
        throw new ConvexError(`Zone "${annotation.label}" must have at least 3 points`);
      }
      for (const pt of annotation.coordinates) {
        assertValidCoord(pt.lng, pt.lat, `zone "${annotation.label}"`);
      }
    }
  }
}

function assertValidPageInput(args: {
  title: string;
  items: PrePlanPageItem[];
  chemicals?: PrePlanChemicalRow[];
}) {
  if (args.title.trim().length > 160) {
    throw new ConvexError("Page title must be 160 characters or fewer");
  }
  if (args.items.length > PRE_PLAN_MAX_PAGE_ITEMS) {
    throw new ConvexError(`A page can have at most ${PRE_PLAN_MAX_PAGE_ITEMS} images`);
  }
  if (args.chemicals && args.chemicals.length > PRE_PLAN_MAX_CHEMICALS) {
    throw new ConvexError(
      `Chemical manifest can have at most ${PRE_PLAN_MAX_CHEMICALS} rows`,
    );
  }
}

const prePlanInputFields = {
  planNumber: v.optional(v.string()),
  premisesName: v.string(),
  address: v.string(),
  suburb: v.optional(v.string()),
  mapRef: v.optional(v.string()),
  brigadeArea: v.optional(v.string()),
  brigadeName: v.optional(v.string()),
  responseCode: v.optional(v.string()),
  status: prePlanStatusValidator,
  circulated: v.optional(v.boolean()),

  hasKeys: v.boolean(),
  linkedKeyId: v.optional(v.id("keys")),
  keyPegLabel: v.optional(v.string()),
  keyItemsSummary: v.optional(v.array(v.string())),
  alarmNumber: v.optional(v.string()),
  isAlarmedPremises: v.boolean(),
  aseNumber: v.optional(v.string()),
  accessCodeLabel: v.optional(accessCodeLabelValidator),
  doorCodes: v.optional(v.string()),

  appliances: prePlanAppliancesValidator,
  escalation: prePlanEscalationValidator,
  businessType: v.string(),
  fipLocation: v.string(),
  alarmTypes: prePlanAlarmTypesValidator,
  services: prePlanServicesValidator,
  occupancy: prePlanOccupancyValidator,
  specialInfo: v.array(prePlanSpecialInfoItemValidator),
  contacts: prePlanContactsValidator,
  hazards: v.array(prePlanHazardValidator),
  hazardsNote: v.optional(v.string()),
  waterSupply: prePlanWaterSupplyValidator,

  showFirePanelSection: v.boolean(),
  firePanelCaption: v.optional(v.string()),
  firePanelPhotos: v.array(prePlanPhotoValidator),
  streetViewCaption: v.optional(v.string()),
  streetViewPhotos: v.array(prePlanPhotoValidator),

  dateChecked: v.optional(v.number()),
  checkedByName: v.optional(v.string()),
  checkedByUserId: v.optional(v.id("users")),
  reviewDate: v.optional(v.number()),
};

const listSummaryValidator = v.object({
  _id: v.id("prePlans"),
  planNumber: v.optional(v.string()),
  premisesName: v.string(),
  address: v.string(),
  suburb: v.optional(v.string()),
  mapRef: v.optional(v.string()),
  brigadeArea: v.optional(v.string()),
  brigadeName: v.optional(v.string()),
  responseCode: v.optional(v.string()),
  status: prePlanStatusValidator,
  circulated: v.optional(v.boolean()),
  hasKeys: v.boolean(),
  linkedKeyId: v.optional(v.id("keys")),
  linkedKeyPeg: v.union(v.string(), v.null()),
  keyPegLabel: v.optional(v.string()),
  alarmNumber: v.optional(v.string()),
  isAlarmedPremises: v.boolean(),
  aseNumber: v.optional(v.string()),
  businessType: v.string(),
  hazardsCount: v.number(),
  dateChecked: v.optional(v.number()),
  checkedByName: v.optional(v.string()),
  reviewDate: v.optional(v.number()),
  hasMap: v.boolean(),
  mapAnnotationCount: v.number(),
  pageCount: v.number(),
  updatedAt: v.number(),
});

const photoWithUrlValidator = v.object({
  storageId: v.id("_storage"),
  caption: v.optional(v.string()),
  url: v.union(v.string(), v.null()),
});

const pageItemWithUrlValidator = v.object({
  id: v.string(),
  storageId: v.id("_storage"),
  caption: v.optional(v.string()),
  fit: v.optional(v.union(v.literal("contain"), v.literal("cover"))),
  url: v.union(v.string(), v.null()),
});

const prePlanDetailValidator = v.object({
  _id: v.id("prePlans"),
  _creationTime: v.number(),
  planNumber: v.optional(v.string()),
  premisesName: v.string(),
  address: v.string(),
  suburb: v.optional(v.string()),
  mapRef: v.optional(v.string()),
  brigadeArea: v.optional(v.string()),
  brigadeName: v.optional(v.string()),
  responseCode: v.optional(v.string()),
  status: prePlanStatusValidator,
  circulated: v.optional(v.boolean()),

  hasKeys: v.boolean(),
  linkedKeyId: v.optional(v.id("keys")),
  linkedKey: v.union(
    v.null(),
    v.object({
      _id: v.id("keys"),
      pegNumber: v.string(),
      siteName: v.string(),
      itemSummary: v.string(),
      itemTypes: v.array(v.string()),
    }),
  ),
  keyPegLabel: v.optional(v.string()),
  keyItemsSummary: v.optional(v.array(v.string())),
  alarmNumber: v.optional(v.string()),
  isAlarmedPremises: v.boolean(),
  aseNumber: v.optional(v.string()),
  accessCodeLabel: v.optional(accessCodeLabelValidator),
  doorCodes: v.optional(v.string()),

  appliances: prePlanAppliancesValidator,
  escalation: prePlanEscalationValidator,
  businessType: v.string(),
  fipLocation: v.string(),
  alarmTypes: prePlanAlarmTypesValidator,
  services: prePlanServicesValidator,
  occupancy: prePlanOccupancyValidator,
  specialInfo: v.array(prePlanSpecialInfoItemValidator),
  contacts: prePlanContactsValidator,
  hazards: v.array(prePlanHazardValidator),
  hazardsNote: v.optional(v.string()),
  waterSupply: prePlanWaterSupplyValidator,

  showFirePanelSection: v.boolean(),
  firePanelCaption: v.optional(v.string()),
  firePanelPhotos: v.array(photoWithUrlValidator),
  streetViewCaption: v.optional(v.string()),
  streetViewPhotos: v.array(photoWithUrlValidator),

  dateChecked: v.optional(v.number()),
  checkedByName: v.optional(v.string()),
  checkedByUserId: v.optional(v.id("users")),
  reviewDate: v.optional(v.number()),

  createdBy: v.id("users"),
  updatedBy: v.id("users"),
  createdAt: v.number(),
  updatedAt: v.number(),

  map: v.union(
    v.null(),
    v.object({
      _id: v.id("prePlanMaps"),
      prePlanId: v.id("prePlans"),
      enabled: v.boolean(),
      includeInPrint: v.boolean(),
      title: v.optional(v.string()),
      latitude: v.number(),
      longitude: v.number(),
      zoom: v.number(),
      bearing: v.number(),
      baseLayer: mapBaseLayerValidator,
      routeNotes: v.optional(v.string()),
      annotations: v.array(mapAnnotationValidator),
      snapshotStorageId: v.optional(v.id("_storage")),
      snapshotUrl: v.union(v.string(), v.null()),
      snapshotUpdatedAt: v.optional(v.number()),
      updatedBy: v.id("users"),
      updatedAt: v.number(),
    }),
  ),
  pages: v.array(
    v.object({
      _id: v.id("prePlanPages"),
      prePlanId: v.id("prePlans"),
      order: v.number(),
      title: v.string(),
      layout: prePlanPageLayoutValidator,
      items: v.array(pageItemWithUrlValidator),
      chemicals: v.optional(v.array(prePlanChemicalRowValidator)),
      notes: v.optional(v.string()),
      updatedBy: v.id("users"),
      updatedAt: v.number(),
    }),
  ),
});

export const list = query({
  args: {
    status: v.optional(prePlanStatusValidator),
    brigadeName: v.optional(v.string()),
    search: v.optional(v.string()),
    reviewFilter: v.optional(
      v.union(v.literal("all"), v.literal("overdue"), v.literal("due_soon")),
    ),
    nowMs: v.optional(v.number()),
  },
  returns: v.array(listSummaryValidator),
  handler: async (ctx, args) => {
    if (!(await getModuleUser(ctx, MODULE_READ_ID, MODULE_ADMIN_ID))) {
      return [];
    }

    const rawPlans = args.status
      ? await ctx.db
          .query("prePlans")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .order("desc")
          .take(MAX_LIST_RESULTS)
      : await ctx.db
          .query("prePlans")
          .withIndex("by_updatedAt")
          .order("desc")
          .take(MAX_LIST_RESULTS);

    const search = args.search?.trim().toLowerCase() ?? "";
    const brigadeFilter = args.brigadeName?.trim().toLowerCase() ?? "";

    const filtered = rawPlans.filter((plan) => {
      if (brigadeFilter && (plan.brigadeName ?? "").toLowerCase() !== brigadeFilter) {
        return false;
      }

      if (search) {
        const haystack = [
          plan.premisesName,
          plan.address,
          plan.suburb,
          plan.mapRef,
          plan.alarmNumber,
          plan.aseNumber,
          plan.planNumber,
          plan.businessType,
          plan.brigadeArea,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }

      if (args.reviewFilter && args.reviewFilter !== "all" && args.nowMs !== undefined) {
        if (plan.reviewDate === undefined) return false;
        if (args.reviewFilter === "overdue" && !(plan.reviewDate < args.nowMs)) {
          return false;
        }
        if (
          args.reviewFilter === "due_soon" &&
          !(plan.reviewDate >= args.nowMs && plan.reviewDate <= args.nowMs + DUE_SOON_WINDOW_MS)
        ) {
          return false;
        }
      }

      return true;
    });

    const summaries = await Promise.all(
      filtered.map(async (plan) => {
        const [linkedKey, mapRow, pageRows] = await Promise.all([
          plan.linkedKeyId ? ctx.db.get("keys", plan.linkedKeyId) : Promise.resolve(null),
          ctx.db
            .query("prePlanMaps")
            .withIndex("by_prePlanId", (q) => q.eq("prePlanId", plan._id))
            .first(),
          ctx.db
            .query("prePlanPages")
            .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", plan._id))
            .take(PRE_PLAN_MAX_PAGES),
        ]);

        return {
          _id: plan._id,
          planNumber: plan.planNumber,
          premisesName: plan.premisesName,
          address: plan.address,
          suburb: plan.suburb,
          mapRef: plan.mapRef,
          brigadeArea: plan.brigadeArea,
          brigadeName: plan.brigadeName,
          responseCode: plan.responseCode,
          status: plan.status,
          circulated: plan.circulated,
          hasKeys: plan.hasKeys,
          linkedKeyId: plan.linkedKeyId,
          linkedKeyPeg: linkedKey?.pegNumber ?? null,
          keyPegLabel: plan.keyPegLabel,
          alarmNumber: plan.alarmNumber,
          isAlarmedPremises: plan.isAlarmedPremises,
          aseNumber: plan.aseNumber,
          businessType: plan.businessType,
          hazardsCount: plan.hazards.length,
          dateChecked: plan.dateChecked,
          checkedByName: plan.checkedByName,
          reviewDate: plan.reviewDate,
          hasMap: Boolean(mapRow?.enabled),
          mapAnnotationCount: mapRow?.annotations.length ?? 0,
          pageCount: pageRows.length,
          updatedAt: plan.updatedAt,
        };
      }),
    );

    return summaries.sort((a, b) => a.premisesName.localeCompare(b.premisesName));
  },
});

export const get = query({
  args: { id: v.id("prePlans") },
  returns: v.union(v.null(), prePlanDetailValidator),
  handler: async (ctx, args) => {
    if (!(await getModuleUser(ctx, MODULE_READ_ID, MODULE_ADMIN_ID))) {
      return null;
    }

    const plan = await ctx.db.get("prePlans", args.id);
    if (!plan) return null;

    const [firePanelPhotos, streetViewPhotos, mapRow, pageRows, linkedKeyDoc] =
      await Promise.all([
        Promise.all(
          plan.firePanelPhotos.map(async (photo) => ({
            ...photo,
            url: await ctx.storage.getUrl(photo.storageId),
          })),
        ),
        Promise.all(
          plan.streetViewPhotos.map(async (photo) => ({
            ...photo,
            url: await ctx.storage.getUrl(photo.storageId),
          })),
        ),
        ctx.db
          .query("prePlanMaps")
          .withIndex("by_prePlanId", (q) => q.eq("prePlanId", plan._id))
          .first(),
        ctx.db
          .query("prePlanPages")
          .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", plan._id))
          .order("asc")
          .take(PRE_PLAN_MAX_PAGES),
        plan.linkedKeyId ? ctx.db.get("keys", plan.linkedKeyId) : Promise.resolve(null),
      ]);

    let linkedKey: {
      _id: Id<"keys">;
      pegNumber: string;
      siteName: string;
      itemSummary: string;
      itemTypes: string[];
    } | null = null;
    if (linkedKeyDoc) {
      const items = await ctx.db
        .query("keyItems")
        .withIndex("by_keyId", (q) => q.eq("keyId", linkedKeyDoc._id))
        .take(25);
      const counts: Record<string, number> = {};
      const itemTypes: string[] = [];
      for (const item of items) {
        counts[item.type] = (counts[item.type] || 0) + 1;
        if (!itemTypes.includes(item.type.toUpperCase())) {
          itemTypes.push(item.type.toUpperCase());
        }
      }
      const itemSummary = Object.entries(counts)
        .map(([type, count]) => `${count} ${type}${count > 1 ? "s" : ""}`)
        .join(", ");
      linkedKey = {
        _id: linkedKeyDoc._id,
        pegNumber: linkedKeyDoc.pegNumber,
        siteName: linkedKeyDoc.siteName,
        itemSummary,
        itemTypes,
      };
    }

    const map = mapRow
      ? {
          _id: mapRow._id,
          prePlanId: mapRow.prePlanId,
          enabled: mapRow.enabled,
          includeInPrint: mapRow.includeInPrint,
          title: mapRow.title,
          latitude: mapRow.latitude,
          longitude: mapRow.longitude,
          zoom: mapRow.zoom,
          bearing: mapRow.bearing,
          baseLayer: mapRow.baseLayer,
          routeNotes: mapRow.routeNotes,
          annotations: mapRow.annotations,
          snapshotStorageId: mapRow.snapshotStorageId,
          snapshotUrl: mapRow.snapshotStorageId
            ? await ctx.storage.getUrl(mapRow.snapshotStorageId)
            : null,
          snapshotUpdatedAt: mapRow.snapshotUpdatedAt,
          updatedBy: mapRow.updatedBy,
          updatedAt: mapRow.updatedAt,
        }
      : null;

    const pages = await Promise.all(
      pageRows.map(async (page) => ({
        _id: page._id,
        prePlanId: page.prePlanId,
        order: page.order,
        title: page.title,
        layout: page.layout,
        items: await Promise.all(
          page.items.map(async (item) => ({
            ...item,
            url: await ctx.storage.getUrl(item.storageId),
          })),
        ),
        chemicals: page.chemicals,
        notes: page.notes,
        updatedBy: page.updatedBy,
        updatedAt: page.updatedAt,
      })),
    );

    return {
      ...plan,
      linkedKey,
      firePanelPhotos,
      streetViewPhotos,
      map,
      pages,
    };
  },
});

export const getAudit = query({
  args: { prePlanId: v.id("prePlans") },
  returns: v.array(
    v.object({
      _id: v.id("prePlanAudit"),
      prePlanId: v.id("prePlans"),
      action: prePlanAuditActionValidator,
      actorId: v.id("users"),
      actorName: v.string(),
      summary: v.string(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    if (!(await getModuleUser(ctx, MODULE_READ_ID, MODULE_ADMIN_ID))) {
      return [];
    }
    const entries = await ctx.db
      .query("prePlanAudit")
      .withIndex("by_prePlanId_and_createdAt", (q) => q.eq("prePlanId", args.prePlanId))
      .order("desc")
      .take(MAX_AUDIT_RESULTS);
    return entries.map((e) => ({
      _id: e._id,
      prePlanId: e.prePlanId,
      action: e.action,
      actorId: e.actorId,
      actorName: e.actorName,
      summary: e.summary,
      createdAt: e.createdAt,
    }));
  },
});

export const listKeysForLinking = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("keys"),
      pegNumber: v.string(),
      siteName: v.string(),
      address: v.string(),
      itemTypes: v.array(v.string()),
    }),
  ),
  handler: async (ctx) => {
    if (!(await getModuleUser(ctx, MODULE_ADMIN_ID))) {
      return [];
    }
    const keyRows = await ctx.db
      .query("keys")
      .withIndex("by_pegNumber")
      .take(MAX_LIST_RESULTS);

    return await Promise.all(
      keyRows.map(async (key) => {
        const items = await ctx.db
          .query("keyItems")
          .withIndex("by_keyId", (q) => q.eq("keyId", key._id))
          .take(25);
        const itemTypes: string[] = [];
        for (const item of items) {
          const upper = item.type.toUpperCase();
          if (!itemTypes.includes(upper)) itemTypes.push(upper);
        }
        return {
          _id: key._id,
          pegNumber: key.pegNumber,
          siteName: key.siteName,
          address: key.address,
          itemTypes,
        };
      }),
    );
  },
});

export const listReviewers = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("users"),
      displayName: v.string(),
      rank: v.optional(v.string()),
    }),
  ),
  handler: async (ctx) => {
    if (!(await getModuleUser(ctx, MODULE_ADMIN_ID))) {
      return [];
    }
    const users = await ctx.db.query("users").take(MAX_LIST_RESULTS);
    return users
      .filter(isMemberAccount)
      .map((u) => ({
        _id: u._id,
        displayName: actorDisplayName(u),
        rank: u.rank,
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  },
});

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    ...prePlanInputFields,
    initialMap: v.optional(
      v.object({
        enabled: v.boolean(),
        includeInPrint: v.boolean(),
        title: v.optional(v.string()),
        latitude: v.number(),
        longitude: v.number(),
        zoom: v.number(),
        bearing: v.number(),
        baseLayer: mapBaseLayerValidator,
        routeNotes: v.optional(v.string()),
      }),
    ),
  },
  returns: v.id("prePlans"),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to create pre-plans",
    );

    assertValidPrePlanPayload(args);
    if (args.initialMap) {
      assertValidMapInput({
        latitude: args.initialMap.latitude,
        longitude: args.initialMap.longitude,
        zoom: args.initialMap.zoom,
        bearing: args.initialMap.bearing,
        annotations: [],
      });
    }

    const { initialMap, ...planFields } = args;
    const now = Date.now();
    const prePlanId = await ctx.db.insert("prePlans", {
      ...planFields,
      planNumber: cleanOptionalString(planFields.planNumber),
      premisesName: planFields.premisesName.trim(),
      address: planFields.address.trim(),
      suburb: cleanOptionalString(planFields.suburb),
      mapRef: cleanOptionalString(planFields.mapRef),
      brigadeArea: cleanOptionalString(planFields.brigadeArea),
      brigadeName: cleanOptionalString(planFields.brigadeName),
      responseCode: cleanOptionalString(planFields.responseCode),
      keyPegLabel: cleanOptionalString(planFields.keyPegLabel),
      alarmNumber: cleanOptionalString(planFields.alarmNumber),
      aseNumber: cleanOptionalString(planFields.aseNumber),
      doorCodes: cleanOptionalString(planFields.doorCodes),
      hazardsNote: cleanOptionalString(planFields.hazardsNote),
      firePanelCaption: cleanOptionalString(planFields.firePanelCaption),
      streetViewCaption: cleanOptionalString(planFields.streetViewCaption),
      checkedByName: cleanOptionalString(planFields.checkedByName),
      createdBy: actor._id,
      updatedBy: actor._id,
      createdAt: now,
      updatedAt: now,
    });

    if (initialMap) {
      await ctx.db.insert("prePlanMaps", {
        prePlanId,
        enabled: initialMap.enabled,
        includeInPrint: initialMap.includeInPrint,
        title: cleanOptionalString(initialMap.title),
        latitude: initialMap.latitude,
        longitude: initialMap.longitude,
        zoom: initialMap.zoom,
        bearing: initialMap.bearing,
        baseLayer: initialMap.baseLayer,
        routeNotes: cleanOptionalString(initialMap.routeNotes),
        annotations: [],
        updatedBy: actor._id,
        updatedAt: now,
      });
    }

    await appendAudit(ctx, {
      prePlanId,
      action: "created",
      actor,
      summary: `Created pre-plan for ${planFields.premisesName.trim()}`,
      createdAt: now,
    });

    return prePlanId;
  },
});

function summarizeUpdates(existing: Doc<"prePlans">, next: typeof prePlanInputFields extends Record<string, unknown> ? Record<string, unknown> : never): string {
  const sections: string[] = [];
  if (
    existing.premisesName !== String(next.premisesName).trim() ||
    existing.address !== String(next.address).trim() ||
    existing.mapRef !== cleanOptionalString(next.mapRef as string | undefined) ||
    existing.brigadeArea !== cleanOptionalString(next.brigadeArea as string | undefined) ||
    existing.status !== next.status
  ) {
    sections.push("Identity");
  }
  if (
    existing.hasKeys !== next.hasKeys ||
    existing.linkedKeyId !== next.linkedKeyId ||
    existing.alarmNumber !== cleanOptionalString(next.alarmNumber as string | undefined) ||
    existing.aseNumber !== cleanOptionalString(next.aseNumber as string | undefined) ||
    existing.doorCodes !== cleanOptionalString(next.doorCodes as string | undefined)
  ) {
    sections.push("Keys/Alarm");
  }
  if (JSON.stringify(existing.appliances) !== JSON.stringify(next.appliances)) {
    sections.push("Appliances");
  }
  if (JSON.stringify(existing.escalation) !== JSON.stringify(next.escalation)) {
    sections.push("Escalation");
  }
  if (
    existing.businessType !== next.businessType ||
    existing.fipLocation !== next.fipLocation ||
    JSON.stringify(existing.alarmTypes) !== JSON.stringify(next.alarmTypes) ||
    JSON.stringify(existing.services) !== JSON.stringify(next.services) ||
    JSON.stringify(existing.occupancy) !== JSON.stringify(next.occupancy) ||
    JSON.stringify(existing.specialInfo) !== JSON.stringify(next.specialInfo) ||
    JSON.stringify(existing.contacts) !== JSON.stringify(next.contacts)
  ) {
    sections.push("Premises Details");
  }
  if (
    JSON.stringify(existing.hazards) !== JSON.stringify(next.hazards) ||
    existing.hazardsNote !== cleanOptionalString(next.hazardsNote as string | undefined)
  ) {
    sections.push("Hazards");
  }
  if (JSON.stringify(existing.waterSupply) !== JSON.stringify(next.waterSupply)) {
    sections.push("Water Supply");
  }
  if (
    JSON.stringify(existing.firePanelPhotos) !== JSON.stringify(next.firePanelPhotos) ||
    JSON.stringify(existing.streetViewPhotos) !== JSON.stringify(next.streetViewPhotos) ||
    existing.showFirePanelSection !== next.showFirePanelSection
  ) {
    sections.push("Photos");
  }
  if (
    existing.dateChecked !== next.dateChecked ||
    existing.reviewDate !== next.reviewDate ||
    existing.checkedByName !== cleanOptionalString(next.checkedByName as string | undefined)
  ) {
    sections.push("Review Stamp");
  }

  return sections.length > 0
    ? `Updated ${sections.join(", ")}`
    : "Updated pre-plan details";
}

export const update = mutation({
  args: {
    id: v.id("prePlans"),
    ...prePlanInputFields,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to edit pre-plans",
    );

    const existing = await ctx.db.get("prePlans", args.id);
    if (!existing) throw new ConvexError("Pre-plan not found");

    assertValidPrePlanPayload(args);

    const { id, ...planFields } = args;
    const keptStorageIds = new Set<string>([
      ...planFields.firePanelPhotos.map((p) => p.storageId),
      ...planFields.streetViewPhotos.map((p) => p.storageId),
    ]);

    for (const oldPhoto of [...existing.firePanelPhotos, ...existing.streetViewPhotos]) {
      if (!keptStorageIds.has(oldPhoto.storageId)) {
        await safeDeleteStorage(ctx, oldPhoto.storageId);
      }
    }

    const now = Date.now();
    const cleaned = {
      ...planFields,
      planNumber: cleanOptionalString(planFields.planNumber),
      premisesName: planFields.premisesName.trim(),
      address: planFields.address.trim(),
      suburb: cleanOptionalString(planFields.suburb),
      mapRef: cleanOptionalString(planFields.mapRef),
      brigadeArea: cleanOptionalString(planFields.brigadeArea),
      brigadeName: cleanOptionalString(planFields.brigadeName),
      responseCode: cleanOptionalString(planFields.responseCode),
      keyPegLabel: cleanOptionalString(planFields.keyPegLabel),
      alarmNumber: cleanOptionalString(planFields.alarmNumber),
      aseNumber: cleanOptionalString(planFields.aseNumber),
      doorCodes: cleanOptionalString(planFields.doorCodes),
      hazardsNote: cleanOptionalString(planFields.hazardsNote),
      firePanelCaption: cleanOptionalString(planFields.firePanelCaption),
      streetViewCaption: cleanOptionalString(planFields.streetViewCaption),
      checkedByName: cleanOptionalString(planFields.checkedByName),
    };

    const summary = summarizeUpdates(existing, cleaned);

    await ctx.db.patch("prePlans", id, {
      ...cleaned,
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: id,
      action: "updated",
      actor,
      summary,
      createdAt: now,
    });

    return null;
  },
});

export const markReviewed = mutation({
  args: {
    id: v.id("prePlans"),
    dateChecked: v.number(),
    checkedByName: v.string(),
    checkedByUserId: v.optional(v.id("users")),
    reviewDate: v.number(),
    circulated: v.optional(v.boolean()),
    status: v.optional(prePlanStatusValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to review pre-plans",
    );

    const existing = await ctx.db.get("prePlans", args.id);
    if (!existing) throw new ConvexError("Pre-plan not found");

    const checkedByName = args.checkedByName.trim();
    if (!checkedByName) throw new ConvexError("Checked by name is required");

    const now = Date.now();
    const nextStatus = args.status ?? (existing.status === "needs_review" ? "active" : existing.status);

    await ctx.db.patch("prePlans", args.id, {
      dateChecked: args.dateChecked,
      checkedByName,
      checkedByUserId: args.checkedByUserId,
      reviewDate: args.reviewDate,
      ...(args.circulated !== undefined ? { circulated: args.circulated } : {}),
      status: nextStatus,
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: args.id,
      action: "reviewed",
      actor,
      summary: `Marked reviewed by ${checkedByName}`,
      createdAt: now,
    });

    return null;
  },
});

export const setStatus = mutation({
  args: {
    id: v.id("prePlans"),
    status: prePlanStatusValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to update pre-plan status",
    );

    const existing = await ctx.db.get("prePlans", args.id);
    if (!existing) throw new ConvexError("Pre-plan not found");

    const now = Date.now();
    await ctx.db.patch("prePlans", args.id, {
      status: args.status,
      updatedBy: actor._id,
      updatedAt: now,
    });

    const auditAction: PrePlanAuditAction =
      args.status === "archived"
        ? "archived"
        : existing.status === "archived"
          ? "restored"
          : "updated";

    await appendAudit(ctx, {
      prePlanId: args.id,
      action: auditAction,
      actor,
      summary: `Changed status from ${existing.status} to ${args.status}`,
      createdAt: now,
    });

    return null;
  },
});

export const duplicate = mutation({
  args: {
    id: v.id("prePlans"),
    newPremisesName: v.optional(v.string()),
    newAddress: v.optional(v.string()),
  },
  returns: v.id("prePlans"),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to duplicate pre-plans",
    );

    const existing = await ctx.db.get("prePlans", args.id);
    if (!existing) throw new ConvexError("Pre-plan not found");

    const nextName = (args.newPremisesName?.trim() || `${existing.premisesName} (Copy)`).slice(
      0,
      PRE_PLAN_MAX_NAME,
    );
    const nextAddress = (args.newAddress?.trim() || existing.address).slice(
      0,
      PRE_PLAN_MAX_ADDRESS,
    );

    const now = Date.now();
    const newId = await ctx.db.insert("prePlans", {
      planNumber: undefined,
      premisesName: nextName,
      address: nextAddress,
      suburb: existing.suburb,
      mapRef: existing.mapRef,
      brigadeArea: existing.brigadeArea,
      brigadeName: existing.brigadeName,
      responseCode: existing.responseCode,
      status: "draft",
      circulated: false,

      hasKeys: existing.hasKeys,
      linkedKeyId: existing.linkedKeyId,
      keyPegLabel: existing.keyPegLabel,
      keyItemsSummary: existing.keyItemsSummary,
      alarmNumber: existing.alarmNumber,
      isAlarmedPremises: existing.isAlarmedPremises,
      aseNumber: existing.aseNumber,
      accessCodeLabel: existing.accessCodeLabel,
      doorCodes: existing.doorCodes,

      appliances: existing.appliances,
      escalation: existing.escalation,
      businessType: existing.businessType,
      fipLocation: existing.fipLocation,
      alarmTypes: existing.alarmTypes,
      services: existing.services,
      occupancy: existing.occupancy,
      specialInfo: existing.specialInfo,
      contacts: existing.contacts,
      hazards: existing.hazards,
      hazardsNote: existing.hazardsNote,
      waterSupply: existing.waterSupply,

      showFirePanelSection: existing.showFirePanelSection,
      firePanelCaption: existing.firePanelCaption,
      firePanelPhotos: [],
      streetViewCaption: existing.streetViewCaption,
      streetViewPhotos: [],

      dateChecked: undefined,
      checkedByName: undefined,
      checkedByUserId: undefined,
      reviewDate: undefined,

      createdBy: actor._id,
      updatedBy: actor._id,
      createdAt: now,
      updatedAt: now,
    });

    if (!args.newAddress?.trim()) {
      const existingMap = await ctx.db
        .query("prePlanMaps")
        .withIndex("by_prePlanId", (q) => q.eq("prePlanId", existing._id))
        .first();
      if (existingMap) {
        await ctx.db.insert("prePlanMaps", {
          prePlanId: newId,
          enabled: existingMap.enabled,
          includeInPrint: existingMap.includeInPrint,
          title: existingMap.title,
          latitude: existingMap.latitude,
          longitude: existingMap.longitude,
          zoom: existingMap.zoom,
          bearing: existingMap.bearing,
          baseLayer: existingMap.baseLayer,
          routeNotes: existingMap.routeNotes,
          annotations: existingMap.annotations,
          updatedBy: actor._id,
          updatedAt: now,
        });
      }
    }

    await appendAudit(ctx, {
      prePlanId: newId,
      action: "created",
      actor,
      summary: `Duplicated from ${existing.premisesName}`,
      createdAt: now,
    });

    return newId;
  },
});

export const remove = mutation({
  args: { id: v.id("prePlans") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to delete pre-plans",
    );

    const existing = await ctx.db.get("prePlans", args.id);
    if (!existing) throw new ConvexError("Pre-plan not found");

    for (const photo of [...existing.firePanelPhotos, ...existing.streetViewPhotos]) {
      await safeDeleteStorage(ctx, photo.storageId);
    }

    const mapRow = await ctx.db
      .query("prePlanMaps")
      .withIndex("by_prePlanId", (q) => q.eq("prePlanId", args.id))
      .first();
    if (mapRow) {
      if (mapRow.snapshotStorageId) {
        await safeDeleteStorage(ctx, mapRow.snapshotStorageId);
      }
      await ctx.db.delete("prePlanMaps", mapRow._id);
    }

    const pages = await ctx.db
      .query("prePlanPages")
      .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", args.id))
      .take(100);
    for (const page of pages) {
      for (const item of page.items) {
        await safeDeleteStorage(ctx, item.storageId);
      }
      await ctx.db.delete("prePlanPages", page._id);
    }

    while (true) {
      const batch = await ctx.db
        .query("prePlanAudit")
        .withIndex("by_prePlanId_and_createdAt", (q) => q.eq("prePlanId", args.id))
        .take(200);
      if (batch.length === 0) break;
      for (const entry of batch) {
        await ctx.db.delete("prePlanAudit", entry._id);
      }
      if (batch.length < 200) break;
    }

    await ctx.db.delete("prePlans", args.id);
    return null;
  },
});

export const saveMap = mutation({
  args: {
    prePlanId: v.id("prePlans"),
    enabled: v.boolean(),
    includeInPrint: v.boolean(),
    title: v.optional(v.string()),
    latitude: v.number(),
    longitude: v.number(),
    zoom: v.number(),
    bearing: v.number(),
    baseLayer: mapBaseLayerValidator,
    routeNotes: v.optional(v.string()),
    annotations: v.array(mapAnnotationValidator),
    snapshotStorageId: v.optional(v.id("_storage")),
    clearSnapshot: v.optional(v.boolean()),
  },
  returns: v.id("prePlanMaps"),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to edit pre-plan maps",
    );

    const plan = await ctx.db.get("prePlans", args.prePlanId);
    if (!plan) throw new ConvexError("Pre-plan not found");

    assertValidMapInput(args);

    const existing = await ctx.db
      .query("prePlanMaps")
      .withIndex("by_prePlanId", (q) => q.eq("prePlanId", args.prePlanId))
      .first();

    const now = Date.now();
    let nextSnapshotStorageId = existing?.snapshotStorageId;
    let nextSnapshotUpdatedAt = existing?.snapshotUpdatedAt;

    if (args.clearSnapshot) {
      if (existing?.snapshotStorageId) {
        await safeDeleteStorage(ctx, existing.snapshotStorageId);
      }
      nextSnapshotStorageId = undefined;
      nextSnapshotUpdatedAt = undefined;
    } else if (args.snapshotStorageId !== undefined) {
      if (existing?.snapshotStorageId && existing.snapshotStorageId !== args.snapshotStorageId) {
        await safeDeleteStorage(ctx, existing.snapshotStorageId);
      }
      nextSnapshotStorageId = args.snapshotStorageId;
      nextSnapshotUpdatedAt = now;
    }

    const title = cleanOptionalString(args.title);
    const routeNotes = cleanOptionalString(args.routeNotes);

    let mapId: Id<"prePlanMaps">;
    if (existing) {
      await ctx.db.patch("prePlanMaps", existing._id, {
        enabled: args.enabled,
        includeInPrint: args.includeInPrint,
        title,
        latitude: args.latitude,
        longitude: args.longitude,
        zoom: args.zoom,
        bearing: args.bearing,
        baseLayer: args.baseLayer,
        routeNotes,
        annotations: args.annotations,
        snapshotStorageId: nextSnapshotStorageId,
        snapshotUpdatedAt: nextSnapshotUpdatedAt,
        updatedBy: actor._id,
        updatedAt: now,
      });
      mapId = existing._id;
    } else {
      mapId = await ctx.db.insert("prePlanMaps", {
        prePlanId: args.prePlanId,
        enabled: args.enabled,
        includeInPrint: args.includeInPrint,
        title,
        latitude: args.latitude,
        longitude: args.longitude,
        zoom: args.zoom,
        bearing: args.bearing,
        baseLayer: args.baseLayer,
        routeNotes,
        annotations: args.annotations,
        snapshotStorageId: nextSnapshotStorageId,
        snapshotUpdatedAt: nextSnapshotUpdatedAt,
        updatedBy: actor._id,
        updatedAt: now,
      });
    }

    await ctx.db.patch("prePlans", args.prePlanId, {
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: args.prePlanId,
      action: "map_updated",
      actor,
      summary: `Updated tactical map (${args.annotations.length} annotation${args.annotations.length === 1 ? "" : "s"})`,
      createdAt: now,
    });

    return mapId;
  },
});

export const addPage = mutation({
  args: {
    prePlanId: v.id("prePlans"),
    title: v.string(),
    layout: prePlanPageLayoutValidator,
    items: v.array(prePlanPageItemValidator),
    chemicals: v.optional(v.array(prePlanChemicalRowValidator)),
    notes: v.optional(v.string()),
  },
  returns: v.id("prePlanPages"),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to add pre-plan pages",
    );

    const plan = await ctx.db.get("prePlans", args.prePlanId);
    if (!plan) throw new ConvexError("Pre-plan not found");

    assertValidPageInput(args);

    const existingPages = await ctx.db
      .query("prePlanPages")
      .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", args.prePlanId))
      .order("asc")
      .take(PRE_PLAN_MAX_PAGES + 1);

    if (existingPages.length >= PRE_PLAN_MAX_PAGES) {
      throw new ConvexError(`A pre-plan can have at most ${PRE_PLAN_MAX_PAGES} supplementary pages`);
    }

    const nextOrder =
      existingPages.length === 0
        ? 0
        : existingPages[existingPages.length - 1].order + 1;

    const now = Date.now();
    const pageTitle = args.title.trim();
    const pageId = await ctx.db.insert("prePlanPages", {
      prePlanId: args.prePlanId,
      order: nextOrder,
      title: pageTitle,
      layout: args.layout,
      items: args.items,
      chemicals: args.chemicals,
      notes: cleanOptionalString(args.notes),
      updatedBy: actor._id,
      updatedAt: now,
    });

    await ctx.db.patch("prePlans", args.prePlanId, {
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: args.prePlanId,
      action: "page_added",
      actor,
      summary: `Added supplementary page "${pageTitle || `Page ${nextOrder + 2}`}"`,
      createdAt: now,
    });

    return pageId;
  },
});

export const updatePage = mutation({
  args: {
    pageId: v.id("prePlanPages"),
    title: v.string(),
    layout: prePlanPageLayoutValidator,
    items: v.array(prePlanPageItemValidator),
    chemicals: v.optional(v.array(prePlanChemicalRowValidator)),
    notes: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to edit pre-plan pages",
    );

    const existing = await ctx.db.get("prePlanPages", args.pageId);
    if (!existing) throw new ConvexError("Pre-plan page not found");

    assertValidPageInput(args);

    const keptIds = new Set(args.items.map((item) => item.storageId));
    for (const oldItem of existing.items) {
      if (!keptIds.has(oldItem.storageId)) {
        await safeDeleteStorage(ctx, oldItem.storageId);
      }
    }

    const now = Date.now();
    const pageTitle = args.title.trim();
    await ctx.db.patch("prePlanPages", args.pageId, {
      title: pageTitle,
      layout: args.layout,
      items: args.items,
      chemicals: args.chemicals,
      notes: cleanOptionalString(args.notes),
      updatedBy: actor._id,
      updatedAt: now,
    });

    await ctx.db.patch("prePlans", existing.prePlanId, {
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: existing.prePlanId,
      action: "page_updated",
      actor,
      summary: `Updated supplementary page "${pageTitle || `Page ${existing.order + 2}`}"`,
      createdAt: now,
    });

    return null;
  },
});

export const deletePage = mutation({
  args: { pageId: v.id("prePlanPages") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to delete pre-plan pages",
    );

    const existing = await ctx.db.get("prePlanPages", args.pageId);
    if (!existing) throw new ConvexError("Pre-plan page not found");

    for (const item of existing.items) {
      await safeDeleteStorage(ctx, item.storageId);
    }

    await ctx.db.delete("prePlanPages", args.pageId);

    const remaining = await ctx.db
      .query("prePlanPages")
      .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", existing.prePlanId))
      .order("asc")
      .take(PRE_PLAN_MAX_PAGES);

    const now = Date.now();
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].order !== i) {
        await ctx.db.patch("prePlanPages", remaining[i]._id, { order: i });
      }
    }

    await ctx.db.patch("prePlans", existing.prePlanId, {
      updatedBy: actor._id,
      updatedAt: now,
    });

    await appendAudit(ctx, {
      prePlanId: existing.prePlanId,
      action: "page_deleted",
      actor,
      summary: `Deleted supplementary page "${existing.title || `Page ${existing.order + 2}`}"`,
      createdAt: now,
    });

    return null;
  },
});

export const reorderPages = mutation({
  args: {
    prePlanId: v.id("prePlans"),
    orderedPageIds: v.array(v.id("prePlanPages")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const actor = await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to reorder pre-plan pages",
    );

    const plan = await ctx.db.get("prePlans", args.prePlanId);
    if (!plan) throw new ConvexError("Pre-plan not found");

    const existing = await ctx.db
      .query("prePlanPages")
      .withIndex("by_prePlanId_and_order", (q) => q.eq("prePlanId", args.prePlanId))
      .take(PRE_PLAN_MAX_PAGES + 1);

    const existingIds = new Set(existing.map((p) => p._id));
    if (
      existingIds.size !== args.orderedPageIds.length ||
      new Set(args.orderedPageIds).size !== args.orderedPageIds.length ||
      args.orderedPageIds.some((id) => !existingIds.has(id))
    ) {
      throw new ConvexError("Page reorder list does not match the pages on this pre-plan");
    }

    const now = Date.now();
    for (let i = 0; i < args.orderedPageIds.length; i++) {
      await ctx.db.patch("prePlanPages", args.orderedPageIds[i], {
        order: i,
        updatedBy: actor._id,
        updatedAt: now,
      });
    }

    await ctx.db.patch("prePlans", args.prePlanId, {
      updatedBy: actor._id,
      updatedAt: now,
    });

    return null;
  },
});

export const assertAdminAccess = internalQuery({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await requireModule(
      ctx,
      MODULE_ADMIN_ID,
      "You do not have permission to search pre-plan addresses",
    );
    return null;
  },
});

interface NominatimAddress {
  house_number?: string;
  road?: string;
  suburb?: string;
  town?: string;
  village?: string;
  city_district?: string;
  city?: string;
}

interface NominatimEntry {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function formatNominatimAddress(entry: NominatimEntry): {
  shortAddress: string;
  suburb: string;
} {
  const addr = entry.address;
  if (addr) {
    const street = [addr.house_number, addr.road].filter(Boolean).join(" ").trim();
    const suburb = addr.suburb || addr.town || addr.village || addr.city_district || addr.city || "";
    const combined = [street, suburb].filter(Boolean).join(", ");
    if (combined) {
      return {
        shortAddress: combined.slice(0, PRE_PLAN_MAX_ADDRESS),
        suburb,
      };
    }
  }
  const parts = (entry.display_name ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    shortAddress: parts.slice(0, 2).join(", ").slice(0, PRE_PLAN_MAX_ADDRESS),
    suburb: parts[1] ?? "",
  };
}

export const searchAddress = action({
  args: { query: v.string() },
  returns: v.array(
    v.object({
      shortAddress: v.string(),
      label: v.string(),
      suburb: v.string(),
      latitude: v.number(),
      longitude: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const _access: null = await ctx.runQuery(internal.prePlans.assertAdminAccess, {});
    void _access;

    const q = args.query.trim();
    if (q.length < 3 || q.length > 120) {
      return [];
    }

    const params = new URLSearchParams({
      format: "jsonv2",
      addressdetails: "1",
      countrycodes: "au",
      viewbox: "144.45,-37.75,144.80,-38.00",
      limit: "5",
      q,
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6_000);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?${params.toString()}`,
        {
          headers: {
            Accept: "application/json",
            "User-Agent": "BRAVO-PrePlans/1.0 (WVFB)",
          },
          signal: controller.signal,
        },
      );
      if (!res.ok) return [];
      const raw: unknown = await res.json();
      if (!Array.isArray(raw)) return [];

      const out: Array<{
        shortAddress: string;
        label: string;
        suburb: string;
        latitude: number;
        longitude: number;
      }> = [];

      for (const entry of raw as NominatimEntry[]) {
        const latitude = Number(entry.lat);
        const longitude = Number(entry.lon);
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          continue;
        }
        const { shortAddress, suburb } = formatNominatimAddress(entry);
        const label = (entry.display_name ?? shortAddress).trim();
        if (!shortAddress) continue;
        out.push({ shortAddress, label, suburb, latitude, longitude });
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  },
});

export const generateInternalUploadUrl = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

const importPageInputValidator = v.object({
  title: v.string(),
  layout: prePlanPageLayoutValidator,
  items: v.array(prePlanPageItemValidator),
  chemicals: v.optional(v.array(prePlanChemicalRowValidator)),
  notes: v.optional(v.string()),
});

export const importPrePlanInternal = internalMutation({
  args: {
    ...prePlanInputFields,
    pages: v.optional(v.array(importPageInputValidator)),
    actorUserId: v.optional(v.id("users")),
  },
  returns: v.id("prePlans"),
  handler: async (ctx, args) => {
    let actor: Doc<"users"> | null = args.actorUserId
      ? await ctx.db.get("users", args.actorUserId)
      : null;

    if (!actor) {
      actor = await ctx.db
        .query("users")
        .withIndex("by_isAdmin", (q) => q.eq("isAdmin", true))
        .first();
    }
    if (!actor) {
      actor = await ctx.db.query("users").first();
    }
    if (!actor) {
      throw new ConvexError("No user available to attribute imported pre-plan");
    }

    assertValidPrePlanPayload(args);

    const pages = args.pages ?? [];
    if (pages.length > PRE_PLAN_MAX_PAGES) {
      throw new ConvexError(
        `A pre-plan can have at most ${PRE_PLAN_MAX_PAGES} supplementary pages`,
      );
    }
    for (const page of pages) {
      assertValidPageInput(page);
    }

    const { pages: _pages, actorUserId: _actorUserId, ...planFields } = args;
    void _pages;
    void _actorUserId;

    const now = Date.now();
    const prePlanId = await ctx.db.insert("prePlans", {
      ...planFields,
      planNumber: cleanOptionalString(planFields.planNumber),
      premisesName: planFields.premisesName.trim(),
      address: planFields.address.trim(),
      suburb: cleanOptionalString(planFields.suburb),
      mapRef: cleanOptionalString(planFields.mapRef),
      brigadeArea: cleanOptionalString(planFields.brigadeArea),
      brigadeName: cleanOptionalString(planFields.brigadeName),
      responseCode: cleanOptionalString(planFields.responseCode),
      keyPegLabel: cleanOptionalString(planFields.keyPegLabel),
      alarmNumber: cleanOptionalString(planFields.alarmNumber),
      aseNumber: cleanOptionalString(planFields.aseNumber),
      doorCodes: cleanOptionalString(planFields.doorCodes),
      hazardsNote: cleanOptionalString(planFields.hazardsNote),
      firePanelCaption: cleanOptionalString(planFields.firePanelCaption),
      streetViewCaption: cleanOptionalString(planFields.streetViewCaption),
      checkedByName: cleanOptionalString(planFields.checkedByName),
      createdBy: actor._id,
      updatedBy: actor._id,
      createdAt: now,
      updatedAt: now,
    });

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      await ctx.db.insert("prePlanPages", {
        prePlanId,
        order: i,
        title: page.title.trim(),
        layout: page.layout,
        items: page.items,
        chemicals: page.chemicals,
        notes: cleanOptionalString(page.notes),
        updatedBy: actor._id,
        updatedAt: now,
      });
    }

    await appendAudit(ctx, {
      prePlanId,
      action: "created",
      actor,
      summary: `Imported pre-plan for ${planFields.premisesName.trim()}`,
      createdAt: now,
    });

    return prePlanId;
  },
});
