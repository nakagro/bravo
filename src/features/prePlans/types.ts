import type { Id } from "../../../convex/_generated/dataModel";
import type {
  AccessCodeLabel,
  MapAnnotation,
  MapBaseLayer,
  MapCoord,
  MapLineStyle,
  MapMarkerCategory,
  MapPolygonStyle,
  PrePlanAlarmTypes,
  PrePlanAppliances,
  PrePlanAuditAction,
  PrePlanChemicalRow,
  PrePlanContactPerson,
  PrePlanContacts,
  PrePlanEscalation,
  PrePlanHazard,
  PrePlanOccupancy,
  PrePlanOccupant,
  PrePlanPageLayout,
  PrePlanServices,
  PrePlanSpecialInfoItem,
  PrePlanStatus,
  PrePlanWaterSupply,
} from "../../../convex/lib/prePlanValidators";

export type {
  AccessCodeLabel,
  MapAnnotation,
  MapBaseLayer,
  MapCoord,
  MapLineStyle,
  MapMarkerCategory,
  MapPolygonStyle,
  PrePlanAlarmTypes,
  PrePlanAppliances,
  PrePlanAuditAction,
  PrePlanChemicalRow,
  PrePlanContactPerson,
  PrePlanContacts,
  PrePlanEscalation,
  PrePlanHazard,
  PrePlanOccupancy,
  PrePlanOccupant,
  PrePlanPageLayout,
  PrePlanServices,
  PrePlanSpecialInfoItem,
  PrePlanStatus,
  PrePlanWaterSupply,
};

export interface PrePlanPhotoItem {
  storageId: Id<"_storage">;
  caption?: string;
  url?: string | null;
}

export interface PrePlanLinkedKey {
  _id: Id<"keys">;
  pegNumber: string;
  siteName: string;
  itemSummary: string;
  itemTypes: string[];
}

export interface PrePlanMapData {
  _id?: Id<"prePlanMaps">;
  prePlanId?: Id<"prePlans">;
  enabled: boolean;
  includeInPrint: boolean;
  title?: string;
  latitude: number;
  longitude: number;
  zoom: number;
  bearing: number;
  baseLayer: MapBaseLayer;
  routeNotes?: string;
  annotations: MapAnnotation[];
  snapshotStorageId?: Id<"_storage">;
  snapshotUrl?: string | null;
  snapshotUpdatedAt?: number;
}

export interface PrePlanPageItemWithUrl {
  id: string;
  storageId: Id<"_storage">;
  caption?: string;
  fit?: "contain" | "cover";
  url: string | null;
}

export interface PrePlanPageData {
  _id: Id<"prePlanPages">;
  prePlanId: Id<"prePlans">;
  order: number;
  title: string;
  layout: PrePlanPageLayout;
  items: PrePlanPageItemWithUrl[];
  chemicals?: PrePlanChemicalRow[];
  notes?: string;
  updatedBy: Id<"users">;
  updatedAt: number;
}

export interface PrePlanSummary {
  _id: Id<"prePlans">;
  planNumber?: string;
  premisesName: string;
  address: string;
  suburb?: string;
  mapRef?: string;
  brigadeArea?: string;
  brigadeName?: string;
  responseCode?: string;
  status: PrePlanStatus;
  circulated?: boolean;
  hasKeys: boolean;
  linkedKeyId?: Id<"keys">;
  linkedKeyPeg: string | null;
  keyPegLabel?: string;
  alarmNumber?: string;
  isAlarmedPremises: boolean;
  aseNumber?: string;
  businessType: string;
  hazardsCount: number;
  dateChecked?: number;
  checkedByName?: string;
  reviewDate?: number;
  hasMap: boolean;
  mapAnnotationCount: number;
  pageCount: number;
  updatedAt: number;
}

export interface PrePlanDetail {
  _id: Id<"prePlans">;
  _creationTime: number;
  planNumber?: string;
  premisesName: string;
  address: string;
  suburb?: string;
  mapRef?: string;
  brigadeArea?: string;
  brigadeName?: string;
  responseCode?: string;
  status: PrePlanStatus;
  circulated?: boolean;

  hasKeys: boolean;
  linkedKeyId?: Id<"keys">;
  linkedKey: PrePlanLinkedKey | null;
  keyPegLabel?: string;
  keyItemsSummary?: string[];
  alarmNumber?: string;
  isAlarmedPremises: boolean;
  aseNumber?: string;
  accessCodeLabel?: AccessCodeLabel;
  doorCodes?: string;

  appliances: PrePlanAppliances;
  escalation: PrePlanEscalation;
  businessType: string;
  fipLocation: string;
  alarmTypes: PrePlanAlarmTypes;
  services: PrePlanServices;
  occupancy: PrePlanOccupancy;
  specialInfo: PrePlanSpecialInfoItem[];
  contacts: PrePlanContacts;
  hazards: PrePlanHazard[];
  hazardsNote?: string;
  waterSupply: PrePlanWaterSupply;

  showFirePanelSection: boolean;
  firePanelCaption?: string;
  firePanelPhotos: PrePlanPhotoItem[];
  streetViewCaption?: string;
  streetViewPhotos: PrePlanPhotoItem[];

  dateChecked?: number;
  checkedByName?: string;
  checkedByUserId?: Id<"users">;
  reviewDate?: number;

  createdBy: Id<"users">;
  updatedBy: Id<"users">;
  createdAt: number;
  updatedAt: number;

  map: PrePlanMapData | null;
  pages: PrePlanPageData[];
}

export interface PrePlanAuditEntry {
  _id: Id<"prePlanAudit">;
  prePlanId: Id<"prePlans">;
  action: PrePlanAuditAction;
  actorId: Id<"users">;
  actorName: string;
  summary: string;
  createdAt: number;
}

export interface PrePlanFormValues {
  planNumber: string;
  premisesName: string;
  address: string;
  suburb: string;
  mapRef: string;
  brigadeArea: string;
  brigadeName: string;
  responseCode: string;
  status: PrePlanStatus;
  circulated: boolean;

  hasKeys: boolean;
  linkedKeyId?: Id<"keys">;
  keyPegLabel: string;
  keyItemsSummary: string[];
  alarmNumber: string;
  isAlarmedPremises: boolean;
  aseNumber: string;
  accessCodeLabel: AccessCodeLabel;
  doorCodes: string;

  appliances: PrePlanAppliances;
  escalation: PrePlanEscalation;
  businessType: string;
  fipLocation: string;
  alarmTypes: PrePlanAlarmTypes;
  services: PrePlanServices;
  occupancy: PrePlanOccupancy;
  specialInfo: PrePlanSpecialInfoItem[];
  contacts: PrePlanContacts;
  hazards: PrePlanHazard[];
  hazardsNote: string;
  waterSupply: PrePlanWaterSupply;

  showFirePanelSection: boolean;
  firePanelCaption: string;
  firePanelPhotos: PrePlanPhotoItem[];
  streetViewCaption: string;
  streetViewPhotos: PrePlanPhotoItem[];

  dateChecked?: number;
  checkedByName: string;
  checkedByUserId?: Id<"users">;
  reviewDate?: number;
}
