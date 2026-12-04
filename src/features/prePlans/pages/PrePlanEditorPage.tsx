import { useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { EmptyState } from "@/components/shared/EmptyState";
import { DatePicker } from "@/components/shared/DatePicker";
import { MemberCombobox } from "@/components/shared/MemberCombobox";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BRIGADE_NAME } from "@/lib/brigadeConfig";
import { toastError } from "@/lib/errors";
import { compressImage, validateImageFile } from "@/lib/imageCompression";
import {
  BUSINESS_TYPE_PRESETS,
  createEmptyPrePlanForm,
  fromDateInputValue,
  OCCUPANT_LABEL_PRESETS,
  SYNTHETIC_SAMPLE_PREPLAN,
  toDateInputValue,
} from "../constants";
import type {
  AccessCodeLabel,
  PrePlanFormValues,
  PrePlanPhotoItem,
  PrePlanStatus,
} from "../types";

const NO_LINKED_KEY = "__none__";
const ALL_SECTION_KEYS = [
  "identity",
  "keys-access",
  "appliances",
  "business-fip",
  "services-water",
  "occupancy-contacts",
  "hazards",
  "photos",
  "review",
] as const;

export function PrePlanEditorPage() {
  const { prePlanId } = useParams<{ prePlanId: string }>();
  const isEditing = Boolean(prePlanId);
  const navigate = useNavigate();

  const existing = useQuery(
    api.prePlans.get,
    prePlanId ? { id: prePlanId as Id<"prePlans"> } : "skip",
  );
  const keysList = useQuery(api.prePlans.listKeysForLinking);
  const reviewers = useQuery(api.prePlans.listReviewers);

  const createPlan = useMutation(api.prePlans.create);
  const updatePlan = useMutation(api.prePlans.update);
  const generateUploadUrl = useMutation(api.prePlans.generateUploadUrl);
  const searchAddress = useAction(api.prePlans.searchAddress);

  const [form, setForm] = useState<PrePlanFormValues>(() =>
    createEmptyPrePlanForm(BRIGADE_NAME || "Wyndham Vale"),
  );
  const [hydrated, setHydrated] = useState(!isEditing);
  const [saving, setSaving] = useState(false);
  const [externalReviewerName, setExternalReviewerName] = useState("");
  const [openSections, setOpenSections] = useState<string[]>(() =>
    isEditing ? ["identity"] : ["identity", "keys-access", "appliances"],
  );

  // Geocoded initial coordinates when creating a new pre-plan
  const [initialCoords, setInitialCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [searchingAddr, setSearchingAddr] = useState(false);
  const [addrSuggestions, setAddrSuggestions] = useState<
    Array<{
      shortAddress: string;
      label: string;
      suburb: string;
      latitude: number;
      longitude: number;
    }>
  >([]);

  const [uploadingSection, setUploadingSection] = useState<"fip" | "street" | null>(null);
  const fipInputRef = useRef<HTMLInputElement>(null);
  const streetInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing || hydrated || !existing) return;
    setForm({
      planNumber: existing.planNumber ?? "",
      premisesName: existing.premisesName,
      address: existing.address,
      suburb: existing.suburb ?? "",
      mapRef: existing.mapRef ?? "",
      brigadeArea: existing.brigadeArea ?? "",
      brigadeName: existing.brigadeName ?? "",
      responseCode: existing.responseCode ?? "C",
      status: existing.status,
      circulated: existing.circulated ?? false,
      hasKeys: existing.hasKeys,
      linkedKeyId: existing.linkedKeyId,
      keyPegLabel: existing.keyPegLabel ?? "",
      keyItemsSummary: existing.keyItemsSummary ?? [],
      alarmNumber: existing.alarmNumber ?? "",
      isAlarmedPremises: existing.isAlarmedPremises,
      aseNumber: existing.aseNumber ?? "",
      accessCodeLabel: existing.accessCodeLabel ?? "DOOR CODES",
      doorCodes: existing.doorCodes ?? "",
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
      hazardsNote: existing.hazardsNote ?? "",
      waterSupply: existing.waterSupply,
      showFirePanelSection: existing.showFirePanelSection,
      firePanelCaption: existing.firePanelCaption ?? "",
      firePanelPhotos: existing.firePanelPhotos,
      streetViewCaption: existing.streetViewCaption ?? "",
      streetViewPhotos: existing.streetViewPhotos,
      dateChecked: existing.dateChecked,
      checkedByName: existing.checkedByName ?? "",
      checkedByUserId: existing.checkedByUserId,
      reviewDate: existing.reviewDate,
    });
    setExternalReviewerName(
      !existing.checkedByUserId && existing.checkedByName ? existing.checkedByName : "",
    );
    setHydrated(true);
  }, [existing, hydrated, isEditing]);

  const handleGeocodeAddress = async () => {
    if (form.address.trim().length < 3) {
      toast.error("Enter an address first to look up coordinates");
      return;
    }
    setSearchingAddr(true);
    try {
      const results = await searchAddress({ query: form.address });
      setAddrSuggestions(results);
      if (results.length === 0) {
        toast.info("No matching address results found");
      }
    } catch (err) {
      toastError(err, "Address lookup failed");
    } finally {
      setSearchingAddr(false);
    }
  };

  const handleSelectLinkedKey = (val: string) => {
    if (val === NO_LINKED_KEY) {
      setForm((prev) => ({ ...prev, linkedKeyId: undefined }));
      return;
    }
    const found = keysList?.find((k) => k._id === val);
    setForm((prev) => ({
      ...prev,
      linkedKeyId: val as Id<"keys">,
      hasKeys: true,
      keyPegLabel: found ? found.pegNumber : prev.keyPegLabel,
      keyItemsSummary: found && found.itemTypes.length > 0 ? found.itemTypes.slice(0, 4) : prev.keyItemsSummary,
    }));
  };

  const handleUploadSectionPhotos = async (
    section: "fip" | "street",
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const current = section === "fip" ? form.firePanelPhotos : form.streetViewPhotos;
    const remaining = 2 - current.length;
    if (remaining <= 0) {
      toast.error("Maximum of 2 photos per Page 1 section");
      return;
    }

    setUploadingSection(section);
    try {
      const added: PrePlanPhotoItem[] = [];
      for (const file of files.slice(0, remaining)) {
        const check = validateImageFile(file);
        if (!check.valid) {
          toast.error(`${file.name}: ${check.error}`);
          continue;
        }
        const compressed = await compressImage(file, {
          maxSizeMB: 0.45,
          maxWidthOrHeight: 1600,
        });
        const uploadUrl = await generateUploadUrl();
        const res = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": compressed.type },
          body: compressed,
        });
        if (!res.ok) throw new Error("Upload failed");
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        added.push({
          storageId,
          caption: "",
          url: URL.createObjectURL(compressed),
        });
      }
      if (added.length > 0) {
        setForm((prev) => ({
          ...prev,
          ...(section === "fip"
            ? { firePanelPhotos: [...prev.firePanelPhotos, ...added] }
            : { streetViewPhotos: [...prev.streetViewPhotos, ...added] }),
        }));
        toast.success(`Uploaded ${added.length} photo${added.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      toastError(err, "Failed to upload photo");
    } finally {
      setUploadingSection(null);
      if (section === "fip" && fipInputRef.current) fipInputRef.current.value = "";
      if (section === "street" && streetInputRef.current) streetInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.premisesName.trim() || !form.address.trim()) {
      toast.error("Premises name and address are required");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        planNumber: form.planNumber || undefined,
        premisesName: form.premisesName.trim(),
        address: form.address.trim(),
        suburb: form.suburb || undefined,
        mapRef: form.mapRef || undefined,
        brigadeArea: form.brigadeArea || undefined,
        brigadeName: form.brigadeName || undefined,
        responseCode: form.responseCode || undefined,
        status: form.status,
        circulated: form.circulated,
        hasKeys: form.hasKeys,
        linkedKeyId: form.linkedKeyId,
        keyPegLabel: form.keyPegLabel || undefined,
        keyItemsSummary: form.keyItemsSummary
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6),
        alarmNumber: form.alarmNumber || undefined,
        isAlarmedPremises: form.isAlarmedPremises,
        aseNumber: form.aseNumber || undefined,
        accessCodeLabel: form.accessCodeLabel,
        doorCodes: form.doorCodes || undefined,
        appliances: form.appliances,
        escalation: form.escalation,
        businessType: form.businessType.trim(),
        fipLocation: form.fipLocation.trim(),
        alarmTypes: form.alarmTypes,
        services: {
          mainSwitchBoard: form.services.mainSwitchBoard,
          gasIsolation: form.services.gasIsolation,
          waterIsolation: form.services.waterIsolation,
          solarPvIsolation: form.services.solarPvIsolation?.trim() || undefined,
        },
        occupancy: form.occupancy,
        specialInfo: form.specialInfo.filter((s) => s.text.trim().length > 0),
        contacts: form.contacts,
        hazards: form.hazards.filter(
          (h) => h.product.trim() || h.location.trim() || h.hb76.trim(),
        ),
        hazardsNote: form.hazardsNote || undefined,
        waterSupply: form.waterSupply,
        showFirePanelSection: form.showFirePanelSection,
        firePanelCaption: form.firePanelCaption || undefined,
        firePanelPhotos: form.firePanelPhotos.map((p) => ({
          storageId: p.storageId,
          caption: p.caption?.trim() || undefined,
        })),
        streetViewCaption: form.streetViewCaption || undefined,
        streetViewPhotos: form.streetViewPhotos.map((p) => ({
          storageId: p.storageId,
          caption: p.caption?.trim() || undefined,
        })),
        dateChecked: form.dateChecked,
        checkedByName: form.checkedByName || undefined,
        checkedByUserId: form.checkedByUserId,
        reviewDate: form.reviewDate,
      };

      if (isEditing && prePlanId) {
        await updatePlan({ id: prePlanId as Id<"prePlans">, ...payload });
        toast.success("Pre-plan saved");
        navigate(`/pre-plans/${prePlanId}`);
      } else {
        const createdId = await createPlan({
          ...payload,
          ...(initialCoords
            ? {
                initialMap: {
                  enabled: true,
                  includeInPrint: true,
                  title: "SITE TACTICAL MAP",
                  latitude: initialCoords.latitude,
                  longitude: initialCoords.longitude,
                  zoom: 17.5,
                  bearing: 0,
                  baseLayer: "hybrid",
                },
              }
            : {}),
        });
        toast.success("Pre-plan created");
        navigate(`/pre-plans/${createdId}`);
      }
    } catch (err) {
      toastError(err, "Failed to save pre-plan");
    } finally {
      setSaving(false);
    }
  };

  if (isEditing && existing === undefined) {
    return (
      <div className="space-y-4 max-w-5xl" data-component="PrePlanEditorPage">
        <Skeleton className="h-8 w-24 rounded-md" />
        <Skeleton className="h-9 w-64 rounded-md" />
        <Skeleton className="h-64 w-full rounded-lg" />
        <Skeleton className="h-14 w-full rounded-lg" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
    );
  }

  if (isEditing && existing === null) {
    return (
      <div className="max-w-5xl" data-component="PrePlanEditorPage">
        <EmptyState
          icon={<MapPin />}
          title="Pre-plan not found"
          description="This pre-plan may have been removed or the link is incorrect."
          action={
            <Button asChild variant="outline" className="min-h-11">
              <Link to="/pre-plans">Back to Pre-Plans</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const keyOptions = (keysList ?? []).map((k) => ({
    value: k._id,
    label: `${k.pegNumber} - ${k.siteName}`,
    hint: k.itemTypes.join(", "),
  }));
  const reviewerOptions = (reviewers ?? []).map((r) => ({
    _id: r._id,
    name: r.displayName,
    rank: r.rank,
  }));
  const allExpanded = openSections.length === ALL_SECTION_KEYS.length;
  const fieldHeight = "min-h-11 sm:min-h-9";

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 max-w-5xl pb-24"
      data-component="PrePlanEditorPage"
    >
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={isEditing ? `/pre-plans/${prePlanId}` : "/pre-plans"}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>

          <div className="flex items-center gap-2">
            {!isEditing && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 gap-1.5"
                onClick={() => {
                  setForm(SYNTHETIC_SAMPLE_PREPLAN);
                  toast.info("Loaded synthetic sample template");
                }}
              >
                <Sparkles className="h-4 w-4" />
                Fill Sample
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-10 text-xs"
              onClick={() =>
                setOpenSections(allExpanded ? ["identity"] : [...ALL_SECTION_KEYS])
              }
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </Button>
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
          {isEditing ? `Edit ${form.premisesName}` : "New Pre-Plan"}
        </h1>
      </div>

      <Accordion
        type="multiple"
        value={openSections}
        onValueChange={setOpenSections}
        className="space-y-3"
      >
        {/* Premises Identity & Header */}
        <AccordionItem value="identity" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Premises Identity &amp; Header</span>
          </AccordionTrigger>
          <AccordionContent className="pt-1 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 space-y-1.5">
                <Label htmlFor="pp-name">Premises Name *</Label>
                <Input
                  id="pp-name"
                  className={fieldHeight}
                  value={form.premisesName}
                  onChange={(e) => setForm({ ...form, premisesName: e.target.value })}
                  placeholder="e.g. SAMPLE COMMUNITY AQUATIC CENTRE"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-mapref">Map Ref (Melway / Grid)</Label>
                <Input
                  id="pp-mapref"
                  className={fieldHeight}
                  value={form.mapRef}
                  onChange={(e) => setForm({ ...form, mapRef: e.target.value })}
                  placeholder="e.g. 204 E6"
                />
              </div>
            </div>

            <div className="relative space-y-1.5">
              <Label htmlFor="pp-address">Premises Address *</Label>
              <div className="flex gap-2">
                <Input
                  id="pp-address"
                  className={fieldHeight}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="e.g. 100 Example Avenue, Sampletown"
                  required
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="shrink-0 min-h-11 sm:min-h-9 gap-1.5"
                  disabled={searchingAddr}
                  onClick={() => void handleGeocodeAddress()}
                >
                  {searchingAddr ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MapPin className="h-4 w-4" />
                  )}
                  Locate
                </Button>
              </div>
              {addrSuggestions.length > 0 && (
                <div className="rounded-md border bg-popover shadow-md divide-y mt-1">
                  {addrSuggestions.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({
                          ...prev,
                          address: s.shortAddress.toUpperCase(),
                          suburb: s.suburb || prev.suburb,
                        }));
                        setInitialCoords({ latitude: s.latitude, longitude: s.longitude });
                        setAddrSuggestions([]);
                        toast.success("Address and initial map coordinates set");
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs hover:bg-accent"
                    >
                      <div className="font-medium">{s.shortAddress}</div>
                      <div className="text-muted-foreground truncate">{s.label}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pp-num">Pre-Plan #</Label>
                <Input
                  id="pp-num"
                  className={fieldHeight}
                  value={form.planNumber}
                  onChange={(e) => setForm({ ...form, planNumber: e.target.value })}
                  placeholder="e.g. 024"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-brigade">Brigade Name</Label>
                <Input
                  id="pp-brigade"
                  className={fieldHeight}
                  value={form.brigadeName}
                  onChange={(e) => setForm({ ...form, brigadeName: e.target.value })}
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="pp-area">Brigade Area</Label>
                <Input
                  id="pp-area"
                  className={fieldHeight}
                  value={form.brigadeArea}
                  onChange={(e) => setForm({ ...form, brigadeArea: e.target.value })}
                  placeholder="e.g. WYNDHAM VALE - WYDV3"
                />
              </div>
              <div className="col-span-2 md:col-span-1 space-y-1.5">
                <Label htmlFor="pp-resp">Response</Label>
                <Input
                  id="pp-resp"
                  className={fieldHeight}
                  value={form.responseCode}
                  onChange={(e) => setForm({ ...form, responseCode: e.target.value })}
                  placeholder="C"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="pp-status">Record Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm({ ...form, status: v as PrePlanStatus })}
                >
                  <SelectTrigger id="pp-status" className={fieldHeight}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="needs_review">Needs Review</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between rounded-md border px-3 py-2 min-h-11">
                <div>
                  <Label htmlFor="pp-circulated" className="text-sm font-medium">
                    Circulated
                  </Label>
                  <p className="text-xs text-muted-foreground">Printed / distributed to trucks</p>
                </div>
                <Switch
                  id="pp-circulated"
                  checked={form.circulated}
                  onCheckedChange={(v) => setForm({ ...form, circulated: v })}
                />
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Keys, Alarm & Access */}
        <AccordionItem value="keys-access" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>
              Keys, Alarm &amp; Access
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {form.hasKeys ? "Keys Y" : "No keys"}
                {form.isAlarmedPremises ? " · Alarmed" : ""}
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent allowOverflow className="pt-1 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between rounded-md border px-3 py-2 min-h-11">
                <div>
                  <Label htmlFor="pp-haskeys" className="text-sm font-medium">
                    Brigade Holds Keys (Red Y / N Block)
                  </Label>
                  <p className="text-xs text-muted-foreground">Displays red Y or N in header</p>
                </div>
                <Switch
                  id="pp-haskeys"
                  checked={form.hasKeys}
                  onCheckedChange={(v) => setForm({ ...form, hasKeys: v })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pp-keylink">Link BRAVO Key Register Peg</Label>
                <Combobox
                  id="pp-keylink"
                  options={keyOptions}
                  value={form.linkedKeyId ?? null}
                  onValueChange={(val) => handleSelectLinkedKey(val ?? NO_LINKED_KEY)}
                  placeholder="Search key peg or site..."
                  emptyText="No matching key peg found."
                  clearable
                  showClearButton
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pp-peg">Key Peg Label (Header Line 1)</Label>
                <Input
                  id="pp-peg"
                  className={fieldHeight}
                  value={form.keyPegLabel}
                  onChange={(e) => setForm({ ...form, keyPegLabel: e.target.value })}
                  placeholder="e.g. WYDV #0024 or N/A"
                />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <Label htmlFor="pp-keyitems">Key Items (comma-separated, up to 3 lines)</Label>
                <Input
                  id="pp-keyitems"
                  className={fieldHeight}
                  value={form.keyItemsSummary.join(", ")}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      keyItemsSummary: e.target.value.split(",").map((s) => s.trim()),
                    })
                  }
                  placeholder="e.g. KEY, FOB, SWIPE, TAR"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1">
              <div className="flex items-center justify-between rounded-md border px-3 py-2 min-h-11">
                <Label htmlFor="pp-alarmed" className="text-sm font-medium">
                  Alarmed Premises
                </Label>
                <Switch
                  id="pp-alarmed"
                  checked={form.isAlarmedPremises}
                  onCheckedChange={(v) => setForm({ ...form, isAlarmedPremises: v })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-alarmno">Alarm No</Label>
                <Input
                  id="pp-alarmno"
                  className={fieldHeight}
                  value={form.alarmNumber}
                  onChange={(e) => setForm({ ...form, alarmNumber: e.target.value })}
                  placeholder="e.g. WYDV0024 or N/A"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-aseno">ASE No.</Label>
                <Input
                  id="pp-aseno"
                  className={fieldHeight}
                  value={form.aseNumber}
                  onChange={(e) => setForm({ ...form, aseNumber: e.target.value })}
                  placeholder="e.g. ASE_3024000071"
                  disabled={!form.isAlarmedPremises}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Door / Key Safe Label</Label>
                <div className="flex gap-1.5">
                  <Select
                    value={form.accessCodeLabel}
                    onValueChange={(v) =>
                      setForm({ ...form, accessCodeLabel: v as AccessCodeLabel })
                    }
                  >
                    <SelectTrigger className={`w-32 text-xs ${fieldHeight}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DOOR CODES">DOOR CODES</SelectItem>
                      <SelectItem value="KEY SAFE">KEY SAFE</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    className={fieldHeight}
                    value={form.doorCodes}
                    onChange={(e) => setForm({ ...form, doorCodes: e.target.value })}
                    placeholder="Code / TBC"
                  />
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Appliances & Escalation */}
        <AccordionItem value="appliances" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Appliances &amp; Escalation</span>
          </AccordionTrigger>
          <AccordionContent className="pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Appliances On Scene Location
                </h4>
                <div className="space-y-1.5">
                  <Label htmlFor="pp-pumper">Pumper</Label>
                  <Input
                    id="pp-pumper"
                    className={fieldHeight}
                    value={form.appliances.pumper}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        appliances: { ...form.appliances, pumper: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pp-2pump">2nd Pump</Label>
                  <Input
                    id="pp-2pump"
                    className={fieldHeight}
                    value={form.appliances.secondPump}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        appliances: { ...form.appliances, secondPump: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pp-3pump">3rd Pump</Label>
                  <Input
                    id="pp-3pump"
                    className={fieldHeight}
                    value={form.appliances.thirdPump}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        appliances: { ...form.appliances, thirdPump: e.target.value },
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Escalation Considerations
                </h4>
                {(
                  [
                    ["pumpersTankers", "Pumpers / Tankers"],
                    ["aerials", "Aerials"],
                    ["mcvFcv", "MCV / FCV"],
                    ["specialistAppliance", "Specialist Appliance"],
                    ["stagingArea", "Staging Area"],
                    ["roadClosures", "Road Closures / Traffic Management"],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="space-y-1">
                    <Label className="text-xs">{label}</Label>
                    <Input
                      className={`text-sm ${fieldHeight}`}
                      value={form.escalation[field]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          escalation: { ...form.escalation, [field]: e.target.value },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Business Type, FIP & Alarm Types */}
        <AccordionItem value="business-fip" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Type of Business, FIP &amp; Alarm Types</span>
          </AccordionTrigger>
          <AccordionContent className="pt-1 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pp-biztype">Type of Business</Label>
                <Input
                  id="pp-biztype"
                  className={fieldHeight}
                  list="preplan-biz-presets"
                  value={form.businessType}
                  onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                  placeholder="e.g. PRIMARY SCHOOL"
                />
                <datalist id="preplan-biz-presets">
                  {BUSINESS_TYPE_PRESETS.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pp-fiploc">FIP Location</Label>
                <Input
                  id="pp-fiploc"
                  className={fieldHeight}
                  value={form.fipLocation}
                  onChange={(e) => setForm({ ...form, fipLocation: e.target.value })}
                  placeholder="e.g. MAIN ENTRANCE RHS or NOT AN ALARMED PREMISES"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Alarm Types</Label>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    ["smoke", "Smoke"],
                    ["thermal", "Thermal"],
                    ["sprinkler", "Sprinkler"],
                    ["vesda", "VESDA"],
                    ["gasSuppression", "Gas Suppression"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex min-h-10 items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={form.alarmTypes[key]}
                      onCheckedChange={(checked) =>
                        setForm({
                          ...form,
                          alarmTypes: { ...form.alarmTypes, [key]: checked === true },
                        })
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Services & Water Supply */}
        <AccordionItem value="services-water" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Services &amp; Water Supply</span>
          </AccordionTrigger>
          <AccordionContent className="pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Services / Isolations
                </h4>
                <div className="space-y-1">
                  <Label className="text-xs">Main Switch Board</Label>
                  <Input
                    className={`text-sm ${fieldHeight}`}
                    value={form.services.mainSwitchBoard}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        services: { ...form.services, mainSwitchBoard: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Gas Isolation</Label>
                  <Input
                    className={`text-sm ${fieldHeight}`}
                    value={form.services.gasIsolation}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        services: { ...form.services, gasIsolation: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Water Isolation Point</Label>
                  <Input
                    className={`text-sm ${fieldHeight}`}
                    value={form.services.waterIsolation}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        services: { ...form.services, waterIsolation: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">PV / Solar Isolation (Optional)</Label>
                  <Input
                    className={`text-sm ${fieldHeight}`}
                    value={form.services.solarPvIsolation ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        services: { ...form.services, solarPvIsolation: e.target.value },
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Water Supply
                </h4>
                {(
                  [
                    ["primaryMain", "Primary Main Location"],
                    ["secondaryMain", "Secondary Main Location"],
                    ["ringMain", "Ring Main Location"],
                    ["other", "Other"],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="space-y-1">
                    <Label className="text-xs">{label}</Label>
                    <Input
                      className={`text-sm ${fieldHeight}`}
                      value={form.waterSupply[field]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          waterSupply: { ...form.waterSupply, [field]: e.target.value },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Occupancy, Special Info & Contacts */}
        <AccordionItem value="occupancy-contacts" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Occupancy, Special Info &amp; Contacts</span>
          </AccordionTrigger>
          <AccordionContent className="pt-1 space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Staff (BH)</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.occupancy.staffBh}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      occupancy: { ...form.occupancy, staffBh: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Staff (AH)</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.occupancy.staffAh}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      occupancy: { ...form.occupancy, staffAh: e.target.value },
                    })
                  }
                />
              </div>
              <div className="col-span-2 md:col-span-1 space-y-1">
                <Label className="text-xs">Occupant Label</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  list="preplan-occ-labels"
                  value={form.occupancy.occupantLabel}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      occupancy: { ...form.occupancy, occupantLabel: e.target.value },
                    })
                  }
                />
                <datalist id="preplan-occ-labels">
                  {OCCUPANT_LABEL_PRESETS.map((lbl) => (
                    <option key={lbl} value={lbl} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{form.occupancy.occupantLabel || "Client"} (BH)</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.occupancy.occupantsBh}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      occupancy: { ...form.occupancy, occupantsBh: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{form.occupancy.occupantLabel || "Client"} (AH)</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.occupancy.occupantsAh}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      occupancy: { ...form.occupancy, occupantsAh: e.target.value },
                    })
                  }
                />
              </div>
            </div>

            {/* Special Info */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Special Info Lines</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10 sm:min-h-8 text-xs gap-1"
                  onClick={() =>
                    setForm({
                      ...form,
                      specialInfo: [...form.specialInfo, { text: "", highlight: true }],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Line
                </Button>
              </div>
              {form.specialInfo.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={item.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        specialInfo: prev.specialInfo.map((s, i) =>
                          i === idx ? { ...s, text: val } : s,
                        ),
                      }));
                    }}
                    placeholder="Special tactical note (e.g. boost point location, locked gates)"
                    className={`text-sm ${fieldHeight}`}
                  />
                  <label className="flex min-h-10 items-center gap-1.5 text-xs shrink-0 cursor-pointer">
                    <Checkbox
                      checked={item.highlight}
                      onCheckedChange={(checked) =>
                        setForm((prev) => ({
                          ...prev,
                          specialInfo: prev.specialInfo.map((s, i) =>
                            i === idx ? { ...s, highlight: checked === true } : s,
                          ),
                        }))
                      }
                    />
                    <span className="text-red-600 font-medium">Red</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        specialInfo: prev.specialInfo.filter((_, i) => i !== idx),
                      }))
                    }
                    className="inline-flex min-h-10 min-w-10 items-center justify-center text-muted-foreground hover:text-destructive"
                    aria-label={`Remove line ${idx + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Contacts */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Business Hours</Label>
                <Textarea
                  rows={2}
                  className="text-sm"
                  value={form.contacts.businessHours}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contacts: { ...form.contacts, businessHours: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">After Hours</Label>
                <Textarea
                  rows={2}
                  className="text-sm"
                  value={form.contacts.afterHours}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contacts: { ...form.contacts, afterHours: e.target.value },
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Security</Label>
                <Textarea
                  rows={2}
                  className="text-sm"
                  value={form.contacts.security}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      contacts: { ...form.contacts, security: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Hazards */}
        <AccordionItem value="hazards" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>
              Hazards
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                ({form.hazards.length})
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pt-1 space-y-3">
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-10 sm:min-h-8 text-xs gap-1"
                onClick={() =>
                  setForm({
                    ...form,
                    hazards: [
                      ...form.hazards,
                      { product: "", quantity: "", location: "", hb76: "" },
                    ],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add Hazard Row
              </Button>
            </div>

            {form.hazards.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center rounded-md border p-2.5 sm:border-0 sm:p-0"
              >
                <Input
                  className={`col-span-2 sm:col-span-4 text-xs ${fieldHeight}`}
                  placeholder="Product"
                  value={row.product}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      hazards: prev.hazards.map((h, i) =>
                        i === idx ? { ...h, product: val } : h,
                      ),
                    }));
                  }}
                />
                <Input
                  className={`col-span-1 sm:col-span-2 text-xs ${fieldHeight}`}
                  placeholder="Quantity"
                  value={row.quantity}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      hazards: prev.hazards.map((h, i) =>
                        i === idx ? { ...h, quantity: val } : h,
                      ),
                    }));
                  }}
                />
                <Input
                  className={`col-span-1 sm:col-span-2 text-xs ${fieldHeight}`}
                  placeholder="HB76 #"
                  value={row.hb76}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      hazards: prev.hazards.map((h, i) =>
                        i === idx ? { ...h, hb76: val } : h,
                      ),
                    }));
                  }}
                />
                <Input
                  className={`col-span-2 sm:col-span-3 text-xs ${fieldHeight}`}
                  placeholder="Location"
                  value={row.location}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      hazards: prev.hazards.map((h, i) =>
                        i === idx ? { ...h, location: val } : h,
                      ),
                    }));
                  }}
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      hazards: prev.hazards.filter((_, i) => i !== idx),
                    }))
                  }
                  className="col-span-2 sm:col-span-1 inline-flex min-h-10 items-center justify-end sm:justify-center text-muted-foreground hover:text-destructive"
                  aria-label={`Remove hazard row ${idx + 1}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}

            <div className="space-y-1 pt-1">
              <Label className="text-xs">Hazards Footer Note (Red bold on print)</Label>
              <Input
                className={`text-sm ${fieldHeight}`}
                value={form.hazardsNote}
                onChange={(e) => setForm({ ...form, hazardsNote: e.target.value })}
                placeholder="e.g. REFER TO CHEMICAL MANIFEST"
              />
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Page 1 Photos */}
        <AccordionItem value="photos" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>
              Page 1 Photos (Fire Panel &amp; Street View)
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                ({form.firePanelPhotos.length + form.streetViewPhotos.length})
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Fire Panel Photos */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">View of Fire Panel</Label>
                  <div className="flex items-center gap-2">
                    <Switch
                      id="pp-showfip"
                      checked={form.showFirePanelSection}
                      onCheckedChange={(v) => setForm({ ...form, showFirePanelSection: v })}
                    />
                    <Label htmlFor="pp-showfip" className="text-xs">
                      Show on Print
                    </Label>
                  </div>
                </div>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.firePanelCaption}
                  onChange={(e) => setForm({ ...form, firePanelCaption: e.target.value })}
                  placeholder="Section caption (e.g. FIP located inside main entrance)"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingSection === "fip" || form.firePanelPhotos.length >= 2}
                    onClick={() => fipInputRef.current?.click()}
                    className="min-h-10 sm:min-h-8 text-xs gap-1.5"
                  >
                    {uploadingSection === "fip" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Fire Panel ({form.firePanelPhotos.length}/2)
                  </Button>
                  <input
                    ref={fipInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => void handleUploadSectionPhotos("fip", e)}
                    className="hidden"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {form.firePanelPhotos.map((p, idx) => (
                    <div key={idx} className="relative rounded border p-1.5 space-y-1">
                      {p.url && (
                        <img
                          src={p.url}
                          alt="Fire panel"
                          className="h-24 w-full object-cover rounded"
                        />
                      )}
                      <Input
                        className="min-h-9 text-xs"
                        placeholder="Photo caption"
                        value={p.caption ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            firePanelPhotos: prev.firePanelPhotos.map((it, i) =>
                              i === idx ? { ...it, caption: val } : it,
                            ),
                          }));
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            firePanelPhotos: prev.firePanelPhotos.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute top-1 right-1 rounded-full bg-background/90 p-1 border text-destructive"
                        aria-label={`Remove fire panel photo ${idx + 1}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Street View Photos */}
              <div className="space-y-3">
                <Label className="text-sm font-medium block">Street View of Premise</Label>
                <Input
                  className={`text-sm ${fieldHeight}`}
                  value={form.streetViewCaption}
                  onChange={(e) => setForm({ ...form, streetViewCaption: e.target.value })}
                  placeholder="Section caption (e.g. Example Ave Street View)"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingSection === "street" || form.streetViewPhotos.length >= 2}
                    onClick={() => streetInputRef.current?.click()}
                    className="min-h-10 sm:min-h-8 text-xs gap-1.5"
                  >
                    {uploadingSection === "street" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Upload Street View ({form.streetViewPhotos.length}/2)
                  </Button>
                  <input
                    ref={streetInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => void handleUploadSectionPhotos("street", e)}
                    className="hidden"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {form.streetViewPhotos.map((p, idx) => (
                    <div key={idx} className="relative rounded border p-1.5 space-y-1">
                      {p.url && (
                        <img
                          src={p.url}
                          alt="Street view"
                          className="h-24 w-full object-cover rounded"
                        />
                      )}
                      <Input
                        className="min-h-9 text-xs"
                        placeholder="Photo caption"
                        value={p.caption ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((prev) => ({
                            ...prev,
                            streetViewPhotos: prev.streetViewPhotos.map((it, i) =>
                              i === idx ? { ...it, caption: val } : it,
                            ),
                          }));
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            streetViewPhotos: prev.streetViewPhotos.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute top-1 right-1 rounded-full bg-background/90 p-1 border text-destructive"
                        aria-label={`Remove street view photo ${idx + 1}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Review Stamp */}
        <AccordionItem value="review" className="rounded-lg border bg-card px-4">
          <AccordionTrigger className="py-3.5 text-sm sm:text-base font-semibold hover:no-underline">
            <span>Review Stamp</span>
          </AccordionTrigger>
          <AccordionContent allowOverflow className="pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MemberCombobox
                label="Checked By (Member)"
                options={reviewerOptions}
                value={form.checkedByUserId ?? null}
                onChange={(nextUserId) => {
                  if (nextUserId) {
                    setExternalReviewerName("");
                    const found = reviewers?.find((r) => r._id === nextUserId);
                    setForm((prev) => ({
                      ...prev,
                      checkedByUserId: nextUserId,
                      checkedByName: found ? found.displayName.toUpperCase() : prev.checkedByName,
                    }));
                  } else {
                    setForm((prev) => ({ ...prev, checkedByUserId: undefined }));
                  }
                }}
                externalName={externalReviewerName}
                onExternalChange={(name) => {
                  setExternalReviewerName(name);
                  setForm((prev) => ({
                    ...prev,
                    checkedByUserId: undefined,
                    checkedByName: name.trim() ? name.trim().toUpperCase() : prev.checkedByName,
                  }));
                }}
                placeholder="Search member or type a name..."
                showClearButton
              />

              <div className="space-y-1.5">
                <Label htmlFor="pp-checked-name">Printed Name on Stamp</Label>
                <Input
                  id="pp-checked-name"
                  className={fieldHeight}
                  value={form.checkedByName}
                  onChange={(e) => setForm({ ...form, checkedByName: e.target.value })}
                  placeholder="e.g. J. ELLIS"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Date Checked</Label>
                <DatePicker
                  value={toDateInputValue(form.dateChecked)}
                  onChange={(val) =>
                    setForm({ ...form, dateChecked: fromDateInputValue(val) })
                  }
                  placeholder="Select date checked"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Review Date</Label>
                  <button
                    type="button"
                    onClick={() => {
                      const base = form.dateChecked ? new Date(form.dateChecked) : new Date();
                      const next = new Date(base);
                      next.setFullYear(next.getFullYear() + 1);
                      setForm({ ...form, reviewDate: next.getTime() });
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    +1 Year
                  </button>
                </div>
                <DatePicker
                  value={toDateInputValue(form.reviewDate)}
                  onChange={(val) =>
                    setForm({ ...form, reviewDate: fromDateInputValue(val) })
                  }
                  placeholder="Select review date"
                />
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      {/* Docked Sticky Footer */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border sm:shadow-sm flex items-center justify-between gap-2.5">
        <span className="text-xs text-muted-foreground hidden sm:inline">
          {isEditing
            ? "Saving updates Page 1 immediately across views, printouts, and PDF exports."
            : "After saving, you can annotate the Tactical Map and add supplementary A3 sheets."}
        </span>
        <div className="flex w-full sm:w-auto items-center justify-end gap-2 sm:ml-auto">
          <Button asChild type="button" variant="outline" className="min-h-11 shrink-0">
            <Link to={isEditing ? `/pre-plans/${prePlanId}` : "/pre-plans"}>Cancel</Link>
          </Button>
          <Button
            type="submit"
            disabled={saving || uploadingSection !== null}
            className="min-h-11 flex-1 sm:flex-none gap-1.5"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving..." : isEditing ? "Save Pre-Plan" : "Create Pre-Plan"}
          </Button>
        </div>
      </div>
    </form>
  );
}
