import type { StatusTone } from "@/lib/statusTone";
import type {
  MapLineStyle,
  MapMarkerCategory,
  MapPolygonStyle,
  PrePlanFormValues,
  PrePlanPageLayout,
  PrePlanStatus,
} from "./types";

export interface MarkerMeta {
  category: MapMarkerCategory;
  label: string;
  shortCode: string;
  shape: "circle" | "ring" | "square" | "diamond" | "pill" | "shield";
  fillColor: string;
  strokeColor: string;
  textColor: string;
  description: string;
}

export const TACTICAL_MARKER_ORDER: MapMarkerCategory[] = [
  "fip",
  "hydrant",
  "hydrant_booster",
  "sprinkler_booster",
  "water_isolation",
  "gas_isolation",
  "electricity_isolation",
  "pv_isolation",
  "water_tank",
  "hazard",
  "assembly",
  "staging",
  "entry",
  "note",
];

export const TACTICAL_MARKER_META: Record<MapMarkerCategory, MarkerMeta> = {
  fip: {
    category: "fip",
    label: "Fire Indicator Panel (FIP)",
    shortCode: "FIP",
    shape: "square",
    fillColor: "#DC2626",
    strokeColor: "#FFFFFF",
    textColor: "#FFFFFF",
    description: "Main or sub Fire Indicator Panel / EWIS",
  },
  hydrant: {
    category: "hydrant",
    label: "Hydrant Location",
    shortCode: "H",
    shape: "ring",
    fillColor: "#FACC15",
    strokeColor: "#DC2626",
    textColor: "#991B1B",
    description: "On-site or street fire hydrant",
  },
  hydrant_booster: {
    category: "hydrant_booster",
    label: "Hydrant Booster",
    shortCode: "HB",
    shape: "square",
    fillColor: "#DC2626",
    strokeColor: "#111827",
    textColor: "#FFFFFF",
    description: "Fire brigade hydrant booster assembly",
  },
  sprinkler_booster: {
    category: "sprinkler_booster",
    label: "Sprinkler Booster / SCV",
    shortCode: "SB",
    shape: "square",
    fillColor: "#EA580C",
    strokeColor: "#111827",
    textColor: "#FFFFFF",
    description: "Sprinkler booster and control valve",
  },
  water_isolation: {
    category: "water_isolation",
    label: "Water Isolation",
    shortCode: "W",
    shape: "circle",
    fillColor: "#2563EB",
    strokeColor: "#1E3A8A",
    textColor: "#FFFFFF",
    description: "Main water stop valve / isolation point",
  },
  gas_isolation: {
    category: "gas_isolation",
    label: "Gas Isolation",
    shortCode: "G",
    shape: "circle",
    fillColor: "#16A34A",
    strokeColor: "#14532D",
    textColor: "#FFFFFF",
    description: "Main gas shut-off valve / meter enclosure",
  },
  electricity_isolation: {
    category: "electricity_isolation",
    label: "Electricity Isolation",
    shortCode: "E",
    shape: "square",
    fillColor: "#0284C7",
    strokeColor: "#0C4A6E",
    textColor: "#FFFFFF",
    description: "Main switchboard / MSB isolation",
  },
  pv_isolation: {
    category: "pv_isolation",
    label: "PV / Solar Isolation",
    shortCode: "PV",
    shape: "square",
    fillColor: "#15803D",
    strokeColor: "#052E16",
    textColor: "#FFFFFF",
    description: "Solar PV inverter / DC isolator",
  },
  water_tank: {
    category: "water_tank",
    label: "Fire Water Tank",
    shortCode: "WT",
    shape: "circle",
    fillColor: "#0891B2",
    strokeColor: "#164E63",
    textColor: "#FFFFFF",
    description: "Static fire water storage tank / pump house",
  },
  hazard: {
    category: "hazard",
    label: "Hazmat / Special Risk",
    shortCode: "!",
    shape: "diamond",
    fillColor: "#D97706",
    strokeColor: "#991B1B",
    textColor: "#FFFFFF",
    description: "Dangerous goods, fuel, gas store, or electrical hazard",
  },
  assembly: {
    category: "assembly",
    label: "Assembly Area",
    shortCode: "A",
    shape: "circle",
    fillColor: "#059669",
    strokeColor: "#FFFFFF",
    textColor: "#FFFFFF",
    description: "Occupant emergency assembly area",
  },
  staging: {
    category: "staging",
    label: "Staging / Appliance Spot",
    shortCode: "S",
    shape: "shield",
    fillColor: "#7C3AED",
    strokeColor: "#FFFFFF",
    textColor: "#FFFFFF",
    description: "Appliance staging, aerial, or command location",
  },
  entry: {
    category: "entry",
    label: "Gate / Entry Point",
    shortCode: "IN",
    shape: "pill",
    fillColor: "#4338CA",
    strokeColor: "#FFFFFF",
    textColor: "#FFFFFF",
    description: "Primary vehicle access gate or pedestrian entry",
  },
  note: {
    category: "note",
    label: "Tactical Callout",
    shortCode: "N",
    shape: "pill",
    fillColor: "#FFFFFF",
    strokeColor: "#111827",
    textColor: "#111827",
    description: "Custom on-map label or tactical note",
  },
};

export interface LineStyleMeta {
  style: MapLineStyle;
  label: string;
  color: string;
  width: number;
  dasharray?: number[];
}

export const TACTICAL_LINE_ORDER: MapLineStyle[] = [
  "truck_access",
  "road_closure",
  "water_main",
  "hose_lay",
];

export const TACTICAL_LINE_META: Record<MapLineStyle, LineStyleMeta> = {
  truck_access: {
    style: "truck_access",
    label: "Truck Access Route",
    color: "#2563EB",
    width: 4,
  },
  road_closure: {
    style: "road_closure",
    label: "Road Closure / Traffic Mgmt",
    color: "#DC2626",
    width: 4,
    dasharray: [2, 1.5],
  },
  water_main: {
    style: "water_main",
    label: "Ring / Water Main",
    color: "#0284C7",
    width: 3.5,
  },
  hose_lay: {
    style: "hose_lay",
    label: "Suggested Hose Lay",
    color: "#D97706",
    width: 3.5,
    dasharray: [1, 1.5],
  },
};

export interface PolygonStyleMeta {
  style: MapPolygonStyle;
  label: string;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
}

export const TACTICAL_POLYGON_ORDER: MapPolygonStyle[] = [
  "hazard_zone",
  "building",
  "staging_area",
  "exclusion",
];

export const TACTICAL_POLYGON_META: Record<MapPolygonStyle, PolygonStyleMeta> = {
  hazard_zone: {
    style: "hazard_zone",
    label: "Hazard / Dangerous Goods Zone",
    fillColor: "#DC2626",
    fillOpacity: 0.25,
    strokeColor: "#B91C1C",
  },
  building: {
    style: "building",
    label: "Building / Wing Footprint",
    fillColor: "#334155",
    fillOpacity: 0.25,
    strokeColor: "#0F172A",
  },
  staging_area: {
    style: "staging_area",
    label: "Staging / Marshalling Area",
    fillColor: "#7C3AED",
    fillOpacity: 0.22,
    strokeColor: "#5B21B6",
  },
  exclusion: {
    style: "exclusion",
    label: "Exclusion / No-Entry Zone",
    fillColor: "#D97706",
    fillOpacity: 0.25,
    strokeColor: "#B45309",
  },
};

export const BUSINESS_TYPE_PRESETS = [
  "PRIMARY SCHOOL",
  "SECONDARY COLLEGE",
  "AGED CARE",
  "RETAIL - SHOPPING CENTRE",
  "MULTI TENANCY",
  "NDIS RESIDENCE",
  "COMMUNITY CENTRE",
  "COMMUNITY AQUATIC AND GYM CENTRE",
  "MEDICAL CENTRE",
  "COMMERCIAL COMPLEX",
  "INDUSTRIAL / WAREHOUSE",
  "RAILWAY / TRANSPORT",
];

export const OCCUPANT_LABEL_PRESETS = [
  "Client",
  "Customer",
  "Students",
  "Residents",
  "Patients",
  "Visitors",
];

export const PAGE_LAYOUT_LABELS: Record<PrePlanPageLayout, { label: string; description: string }> = {
  single: {
    label: "Full Page Plan / Diagram",
    description: "One large evacuation diagram, site plan, or fire block plan",
  },
  "two-column": {
    label: "Two Side-by-Side Plans",
    description: "Two plans or wing floor plans placed side-by-side",
  },
  "grid-4": {
    label: "4-Photo Grid (2x2)",
    description: "Four site photos with captions (e.g. hydrants, valves, entry gates)",
  },
  "grid-6": {
    label: "6-Photo Grid (3x2)",
    description: "Six site or hazard photos with bold captions underneath",
  },
  "chemical-manifest": {
    label: "Chemical Manifest + Site Plan",
    description: "Hazardous chemical table above a floor or storage location diagram",
  },
};

export const PRE_PLAN_STATUS_META: Record<
  PrePlanStatus,
  { label: string; tone: StatusTone }
> = {
  active: { label: "Active", tone: "success" },
  needs_review: { label: "Needs Review", tone: "warning" },
  draft: { label: "Draft", tone: "neutral" },
  archived: { label: "Archived", tone: "neutral" },
};

export const DEFAULT_STATION_COORDS = {
  latitude: -37.87186,
  longitude: 144.609538,
  zoom: 17,
};

export function createEmptyPrePlanForm(brigadeName = "Wyndham Vale"): PrePlanFormValues {
  const codePrefix = brigadeName.toUpperCase().includes("WYNDHAM") ? "WYNDHAM VALE - WYDV1" : "";
  return {
    planNumber: "",
    premisesName: "",
    address: "",
    suburb: "",
    mapRef: "",
    brigadeArea: codePrefix,
    brigadeName,
    responseCode: "C",
    status: "active",
    circulated: false,

    hasKeys: false,
    linkedKeyId: undefined,
    keyPegLabel: "",
    keyItemsSummary: [],
    alarmNumber: "",
    isAlarmedPremises: false,
    aseNumber: "",
    accessCodeLabel: "DOOR CODES",
    doorCodes: "",

    appliances: {
      pumper: "",
      secondPump: "",
      thirdPump: "",
    },
    escalation: {
      pumpersTankers: "",
      aerials: "",
      mcvFcv: "",
      specialistAppliance: "",
      stagingArea: "",
      roadClosures: "",
    },
    businessType: "",
    fipLocation: "NOT AN ALARMED PREMISES",
    alarmTypes: {
      smoke: false,
      thermal: false,
      sprinkler: false,
      vesda: false,
      gasSuppression: false,
    },
    services: {
      mainSwitchBoard: "",
      gasIsolation: "",
      waterIsolation: "",
      solarPvIsolation: "",
    },
    occupancy: {
      staffBh: "",
      staffAh: "0",
      others: [],
    },
    specialInfo: [],
    contacts: {
      businessHoursPeople: [],
      afterHoursPeople: [],
      securityPeople: [],
    },
    hazards: [],
    hazardsNote: "",
    waterSupply: {
      primaryMain: "",
      secondaryMain: "",
      ringMain: "",
      other: "",
    },

    showFirePanelSection: true,
    firePanelCaption: "",
    firePanelPhotos: [],
    streetViewCaption: "",
    streetViewPhotos: [],

    dateChecked: undefined,
    checkedByName: "",
    checkedByUserId: undefined,
    reviewDate: undefined,
  };
}

export const SYNTHETIC_SAMPLE_PREPLAN: PrePlanFormValues = {
  planNumber: "099",
  premisesName: "SAMPLE COMMUNITY AQUATIC CENTRE",
  address: "100 EXAMPLE AVENUE, SAMPLETOWN",
  suburb: "Sampletown",
  mapRef: "204 A1",
  brigadeArea: "WYNDHAM VALE - WYDV1",
  brigadeName: "Wyndham Vale",
  responseCode: "C",
  status: "active",
  circulated: true,

  hasKeys: true,
  linkedKeyId: undefined,
  keyPegLabel: "SMP #099",
  keyItemsSummary: ["KEY", "SWIPE", "TAR"],
  alarmNumber: "SMP0099",
  isAlarmedPremises: true,
  aseNumber: "ASE_3000000099",
  accessCodeLabel: "DOOR CODES",
  doorCodes: "2468#",

  appliances: {
    pumper: "MAIN ENTRANCE CARPARK",
    secondPump: "MAIN ENTRANCE CARPARK",
    thirdPump: "BOOSTER POINT NEAR PUMP ROOM",
  },
  escalation: {
    pumpersTankers: "MAIN ENTRANCE CARPARK",
    aerials: "MAIN ENTRANCE CARPARK",
    mcvFcv: "MAIN ENTRANCE CARPARK",
    specialistAppliance: "STAGE EXAMPLE AVE",
    stagingArea: "MAIN ENTRANCE CARPARK",
    roadClosures: "EXAMPLE AVE / NORTH BOUNDARY RD",
  },
  businessType: "COMMUNITY AQUATIC AND GYM CENTRE",
  fipLocation: "MAIN ENTRANCE FOYER RHS",
  alarmTypes: {
    smoke: true,
    thermal: false,
    sprinkler: true,
    vesda: false,
    gasSuppression: false,
  },
  services: {
    mainSwitchBoard: "EAST SERVICE CORRIDOR",
    gasIsolation: "EXAMPLE AVE CARPARK CAGE",
    waterIsolation: "EXAMPLE AVE CARPARK CAGE",
    solarPvIsolation: "ROOF ACCESS VIA PLANT ROOM",
  },
  occupancy: {
    staffBh: "8",
    staffAh: "0",
    others: [{ label: "Customer", bh: "50 - 120", ah: "0" }],
  },
  specialInfo: [
    { text: "Fire pump enclosure located near hydrant booster cabinet in carpark", highlight: true },
    { text: "Plant room contains bulk pool dosing chemicals (see manifest)", highlight: true },
  ],
  contacts: {
    businessHoursPeople: [{ name: "Centre Manager", phone: "0412 345 678" }],
    afterHoursPeople: [{ name: "Centre Manager", phone: "0412 345 678" }],
    securityPeople: [{ name: "Example Patrols", phone: "03 9000 0000" }],
  },
  hazards: [
    {
      product: "SODIUM HYPOCHLORITE SOLUTION",
      quantity: "400 L",
      location: "PLANT ROOM",
      hb76: "1791",
    },
    {
      product: "HYDROCHLORIC ACID",
      quantity: "200 L",
      location: "PLANT ROOM",
      hb76: "1789",
    },
  ],
  hazardsNote: "REFER TO CHEMICAL MANIFEST ON SUPPLEMENTARY PAGE",
  waterSupply: {
    primaryMain: "Street water mains in Example Ave carpark",
    secondaryMain: "Hydrant booster cabinet near north entry",
    ringMain: "On-site hydrant ring main",
    other: "",
  },

  showFirePanelSection: true,
  firePanelCaption: "FIP located inside main entrance on RHS",
  firePanelPhotos: [],
  streetViewCaption: "Example Avenue / Carpark Street View",
  streetViewPhotos: [],

  dateChecked: Date.UTC(2026, 4, 2),
  checkedByName: "J. ELLIS",
  checkedByUserId: undefined,
  reviewDate: Date.UTC(2027, 4, 2),
};

/** Format timestamp as D/MM/YYYY matching CFA A3 Pre-Plan sheets (e.g. 2/05/2025). */
export function formatPrePlanDate(timestamp?: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "";
  const d = new Date(timestamp);
  const day = d.getDate();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

/** Convert timestamp to YYYY-MM-DD for native <input type="date">. */
export function toDateInputValue(timestamp?: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "";
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parse YYYY-MM-DD from <input type="date"> into UTC-safe local noon timestamp. */
export function fromDateInputValue(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return undefined;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d, 12, 0, 0).getTime();
}

export function getReviewState(
  reviewDate: number | undefined,
  nowMs: number,
): { label: string; tone: StatusTone; kind: "overdue" | "due_soon" | "in_date" | "unset" } {
  if (!reviewDate) {
    return { label: "No review date", tone: "neutral", kind: "unset" };
  }
  const dayMs = 24 * 60 * 60 * 1000;
  if (reviewDate < nowMs) {
    const days = Math.max(1, Math.floor((nowMs - reviewDate) / dayMs));
    return { label: `Overdue ${days}d`, tone: "danger", kind: "overdue" };
  }
  if (reviewDate <= nowMs + 30 * dayMs) {
    const days = Math.max(0, Math.ceil((reviewDate - nowMs) / dayMs));
    return { label: days === 0 ? "Due today" : `Due in ${days}d`, tone: "warning", kind: "due_soon" };
  }
  return { label: `Review ${formatPrePlanDate(reviewDate)}`, tone: "success", kind: "in_date" };
}
