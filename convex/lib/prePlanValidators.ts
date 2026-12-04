import { v, type Infer } from "convex/values";

export const PRE_PLAN_MAX_NAME = 200;
export const PRE_PLAN_MAX_ADDRESS = 300;
export const PRE_PLAN_MAX_PHOTOS_PER_SECTION = 2;
export const PRE_PLAN_MAX_HAZARDS = 30;
export const PRE_PLAN_MAX_SPECIAL_INFO = 20;
export const PRE_PLAN_MAX_KEY_ITEMS = 6;
export const PRE_PLAN_MAX_MAP_ANNOTATIONS = 100;
export const PRE_PLAN_MAX_PAGE_ITEMS = 8;
export const PRE_PLAN_MAX_CHEMICALS = 60;
export const PRE_PLAN_MAX_PAGES = 20;
export const PRE_PLAN_MAX_OCCUPANT_TYPES = 6;
export const PRE_PLAN_MAX_CONTACTS_PER_GROUP = 6;

export const prePlanStatusValidator = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("needs_review"),
  v.literal("archived"),
);
export type PrePlanStatus = Infer<typeof prePlanStatusValidator>;

export const accessCodeLabelValidator = v.union(
  v.literal("DOOR CODES"),
  v.literal("KEY SAFE"),
);
export type AccessCodeLabel = Infer<typeof accessCodeLabelValidator>;

export const prePlanAppliancesValidator = v.object({
  pumper: v.string(),
  secondPump: v.string(),
  thirdPump: v.string(),
  extra: v.optional(
    v.array(
      v.object({
        label: v.string(),
        location: v.string(),
      }),
    ),
  ),
});
export type PrePlanAppliances = Infer<typeof prePlanAppliancesValidator>;

export const prePlanEscalationValidator = v.object({
  pumpersTankers: v.string(),
  aerials: v.string(),
  mcvFcv: v.string(),
  specialistAppliance: v.string(),
  stagingArea: v.string(),
  roadClosures: v.string(),
});
export type PrePlanEscalation = Infer<typeof prePlanEscalationValidator>;

export const prePlanAlarmTypesValidator = v.object({
  smoke: v.boolean(),
  thermal: v.boolean(),
  sprinkler: v.boolean(),
  vesda: v.boolean(),
  gasSuppression: v.boolean(),
});
export type PrePlanAlarmTypes = Infer<typeof prePlanAlarmTypesValidator>;

export const prePlanServicesValidator = v.object({
  mainSwitchBoard: v.string(),
  gasIsolation: v.string(),
  waterIsolation: v.string(),
  solarPvIsolation: v.optional(v.string()),
});
export type PrePlanServices = Infer<typeof prePlanServicesValidator>;

/** One occupant type besides staff, e.g. { label: "Students", bh: "~450", ah: "0" }. */
export const prePlanOccupantValidator = v.object({
  label: v.string(),
  bh: v.string(),
  ah: v.string(),
});
export type PrePlanOccupant = Infer<typeof prePlanOccupantValidator>;

export const prePlanOccupancyValidator = v.object({
  staffBh: v.string(),
  staffAh: v.string(),
  /** Every occupant type besides staff. When set, the single legacy type below is ignored. */
  others: v.optional(v.array(prePlanOccupantValidator)),
  // Legacy: the one occupant type plans held before `others`. Read only when `others` is absent.
  occupantLabel: v.optional(v.string()),
  occupantsBh: v.optional(v.string()),
  occupantsAh: v.optional(v.string()),
});
export type PrePlanOccupancy = Infer<typeof prePlanOccupancyValidator>;

export const prePlanSpecialInfoItemValidator = v.object({
  text: v.string(),
  highlight: v.boolean(),
});
export type PrePlanSpecialInfoItem = Infer<typeof prePlanSpecialInfoItemValidator>;

export const prePlanContactPersonValidator = v.object({
  name: v.string(),
  phone: v.string(),
});
export type PrePlanContactPerson = Infer<typeof prePlanContactPersonValidator>;

export const prePlanContactsValidator = v.object({
  businessHoursPeople: v.optional(v.array(prePlanContactPersonValidator)),
  afterHoursPeople: v.optional(v.array(prePlanContactPersonValidator)),
  securityPeople: v.optional(v.array(prePlanContactPersonValidator)),
  // Legacy free text, one "Name - number" per line. Read only when the matching list is absent.
  businessHours: v.optional(v.string()),
  afterHours: v.optional(v.string()),
  security: v.optional(v.string()),
});
export type PrePlanContacts = Infer<typeof prePlanContactsValidator>;

export const prePlanHazardValidator = v.object({
  product: v.string(),
  quantity: v.string(),
  location: v.string(),
  hb76: v.string(),
});
export type PrePlanHazard = Infer<typeof prePlanHazardValidator>;

export const prePlanWaterSupplyValidator = v.object({
  primaryMain: v.string(),
  secondaryMain: v.string(),
  ringMain: v.string(),
  other: v.string(),
});
export type PrePlanWaterSupply = Infer<typeof prePlanWaterSupplyValidator>;

export const prePlanPhotoValidator = v.object({
  storageId: v.id("_storage"),
  caption: v.optional(v.string()),
});
export type PrePlanPhoto = Infer<typeof prePlanPhotoValidator>;

export const mapBaseLayerValidator = v.union(
  v.literal("satellite"),
  v.literal("hybrid"),
  v.literal("street"),
);
export type MapBaseLayer = Infer<typeof mapBaseLayerValidator>;

export const mapMarkerCategoryValidator = v.union(
  v.literal("fip"),
  v.literal("hydrant"),
  v.literal("hydrant_booster"),
  v.literal("sprinkler_booster"),
  v.literal("water_isolation"),
  v.literal("gas_isolation"),
  v.literal("electricity_isolation"),
  v.literal("pv_isolation"),
  v.literal("water_tank"),
  v.literal("hazard"),
  v.literal("assembly"),
  v.literal("staging"),
  v.literal("entry"),
  v.literal("note"),
);
export type MapMarkerCategory = Infer<typeof mapMarkerCategoryValidator>;

export const mapLineStyleValidator = v.union(
  v.literal("truck_access"),
  v.literal("road_closure"),
  v.literal("water_main"),
  v.literal("hose_lay"),
);
export type MapLineStyle = Infer<typeof mapLineStyleValidator>;

export const mapPolygonStyleValidator = v.union(
  v.literal("hazard_zone"),
  v.literal("building"),
  v.literal("staging_area"),
  v.literal("exclusion"),
);
export type MapPolygonStyle = Infer<typeof mapPolygonStyleValidator>;

export const mapCoordValidator = v.object({
  lng: v.number(),
  lat: v.number(),
});
export type MapCoord = Infer<typeof mapCoordValidator>;

export const mapAnnotationValidator = v.union(
  v.object({
    id: v.string(),
    kind: v.literal("marker"),
    category: mapMarkerCategoryValidator,
    label: v.string(),
    notes: v.optional(v.string()),
    lng: v.number(),
    lat: v.number(),
  }),
  v.object({
    id: v.string(),
    kind: v.literal("line"),
    style: mapLineStyleValidator,
    label: v.string(),
    notes: v.optional(v.string()),
    coordinates: v.array(mapCoordValidator),
  }),
  v.object({
    id: v.string(),
    kind: v.literal("polygon"),
    style: mapPolygonStyleValidator,
    label: v.string(),
    notes: v.optional(v.string()),
    coordinates: v.array(mapCoordValidator),
  }),
);
export type MapAnnotation = Infer<typeof mapAnnotationValidator>;

export const prePlanPageLayoutValidator = v.union(
  v.literal("single"),
  v.literal("two-column"),
  v.literal("grid-4"),
  v.literal("grid-6"),
  v.literal("chemical-manifest"),
);
export type PrePlanPageLayout = Infer<typeof prePlanPageLayoutValidator>;

export const prePlanPageItemValidator = v.object({
  id: v.string(),
  storageId: v.id("_storage"),
  caption: v.optional(v.string()),
  fit: v.optional(v.union(v.literal("contain"), v.literal("cover"))),
});
export type PrePlanPageItem = Infer<typeof prePlanPageItemValidator>;

export const prePlanChemicalRowValidator = v.object({
  chemical: v.string(),
  location: v.string(),
  hazardClass: v.string(),
  packingGroup: v.string(),
  maxQty: v.string(),
});
export type PrePlanChemicalRow = Infer<typeof prePlanChemicalRowValidator>;

export const prePlanAuditActionValidator = v.union(
  v.literal("created"),
  v.literal("updated"),
  v.literal("reviewed"),
  v.literal("map_updated"),
  v.literal("page_added"),
  v.literal("page_updated"),
  v.literal("page_deleted"),
  v.literal("archived"),
  v.literal("restored"),
);
export type PrePlanAuditAction = Infer<typeof prePlanAuditActionValidator>;
