import { Suspense, lazy, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarCheck,
  Copy,
  Download,
  Droplets,
  Flame,
  History,
  KeyRound,
  Loader2,
  Map as MapIcon,
  Pencil,
  Phone,
  Printer,
  ShieldAlert,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageTabs } from "@/components/shared/PageTabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toastError } from "@/lib/errors";
import {
  formatPrePlanDate,
  getReviewState,
  PRE_PLAN_STATUS_META,
} from "../constants";
import { PrePlanReviewDialog } from "../components/PrePlanReviewDialog";
import { ScaledA3Preview } from "../components/ScaledA3Preview";
import { SupplementaryPagesManager } from "../components/SupplementaryPagesManager";

const LazyMapCanvas = lazy(() =>
  import("../map/PrePlanMapCanvas").then((m) => ({ default: m.PrePlanMapCanvas })),
);

type DetailTab = "summary" | "map" | "print" | "pages" | "history";

const DETAIL_TABS: Array<{ key: DetailTab; label: string }> = [
  { key: "summary", label: "Summary" },
  { key: "map", label: "Tactical Map" },
  { key: "print", label: "A3 Print Preview" },
  { key: "pages", label: "Extra Sheets" },
  { key: "history", label: "History" },
];

export function PrePlanDetailPage() {
  const { prePlanId } = useParams<{ prePlanId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTab = searchParams.get("tab");
  const isValidTab = DETAIL_TABS.some((t) => t.key === requestedTab);
  const activeTab: DetailTab = isValidTab ? (requestedTab as DetailTab) : "summary";

  useEffect(() => {
    if (!requestedTab || isValidTab) return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("tab");
        return next;
      },
      { replace: true },
    );
  }, [isValidTab, requestedTab, setSearchParams]);

  const moduleAccess = useQuery(api.modules.getAllModuleAccess);
  const canEdit = moduleAccess?.prePlansAdmin === true;

  const plan = useQuery(
    api.prePlans.get,
    prePlanId ? { id: prePlanId as Id<"prePlans"> } : "skip",
  );
  const audit = useQuery(
    api.prePlans.getAudit,
    prePlanId ? { prePlanId: prePlanId as Id<"prePlans"> } : "skip",
  );

  const duplicatePlan = useMutation(api.prePlans.duplicate);
  const setPlanStatus = useMutation(api.prePlans.setStatus);
  const removePlan = useMutation(api.prePlans.remove);

  const [nowMs] = useState(() => Date.now());
  const [mapEditMode, setMapEditMode] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(
    null,
  );

  const handleTabChange = (tab: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === "summary") next.delete("tab");
        else next.set("tab", tab);
        return next;
      },
      { replace: true },
    );
  };

  const handleDownloadPdf = async () => {
    if (!plan) return;
    setExportingPdf(true);
    try {
      const { exportPrePlanToPdf } = await import("../utils/exportPrePlanToPdf");
      await exportPrePlanToPdf(plan, {
        includeMapPage: true,
        includeSupplementaryPages: true,
      });
      toast.success("Downloaded A3 PDF");
    } catch (err) {
      toastError(err, "Failed to generate A3 PDF");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDuplicate = async () => {
    if (!plan) return;
    try {
      const copyId = await duplicatePlan({ id: plan._id });
      toast.success("Pre-plan duplicated as draft");
      navigate(`/pre-plans/${copyId}/edit`);
    } catch (err) {
      toastError(err, "Failed to duplicate pre-plan");
    }
  };

  const handleToggleArchive = async () => {
    if (!plan) return;
    const nextStatus = plan.status === "archived" ? "active" : "archived";
    try {
      await setPlanStatus({ id: plan._id, status: nextStatus });
      toast.success(
        nextStatus === "archived" ? "Pre-plan archived" : "Pre-plan restored to active",
      );
    } catch (err) {
      toastError(err, "Failed to update status");
    }
  };

  const handleDelete = async () => {
    if (!plan) return;
    try {
      await removePlan({ id: plan._id });
      toast.success("Pre-plan deleted");
      navigate("/pre-plans");
    } catch (err) {
      toastError(err, "Failed to delete pre-plan");
    }
  };

  if (plan === undefined) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Spinner className="size-8 text-muted-foreground" />
      </div>
    );
  }

  if (plan === null) {
    return (
      <div className="py-12 text-center space-y-3">
        <p className="font-medium">Pre-plan not found</p>
        <Button asChild variant="outline">
          <Link to="/pre-plans">Back to Pre-Plans</Link>
        </Button>
      </div>
    );
  }

  const statusMeta = PRE_PLAN_STATUS_META[plan.status];
  const reviewState = getReviewState(plan.reviewDate, nowMs);
  const pegDisplay = plan.keyPegLabel || plan.linkedKey?.pegNumber || "N/A";
  const keyItems =
    plan.keyItemsSummary && plan.keyItemsSummary.length > 0
      ? plan.keyItemsSummary
      : plan.linkedKey?.itemTypes ?? [];

  const activeAlarmTypes = [
    plan.alarmTypes.smoke && "Smoke",
    plan.alarmTypes.thermal && "Thermal",
    plan.alarmTypes.sprinkler && "Sprinkler",
    plan.alarmTypes.vesda && "VESDA",
    plan.alarmTypes.gasSuppression && "Gas Suppression",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-4" data-component="PrePlanDetailPage">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="h-7 px-2 gap-1 -ml-2">
              <Link to="/pre-plans">
                <ArrowLeft className="h-4 w-4" />
                Pre-Plans
              </Link>
            </Button>
            {plan.mapRef && (
              <Badge variant="outline" className="font-mono">
                Map Ref: {plan.mapRef}
              </Badge>
            )}
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            <Badge tone={reviewState.tone}>{reviewState.label}</Badge>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">
            {plan.premisesName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {plan.address}
            {plan.brigadeArea ? ` · ${plan.brigadeArea}` : ""}
            {plan.responseCode ? ` · Response ${plan.responseCode}` : ""}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to={`/pre-plans/${plan._id}/print`}>
              <Printer className="h-4 w-4" />
              Print A3
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={exportingPdf}
            onClick={() => void handleDownloadPdf()}
          >
            {exportingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            A3 PDF
          </Button>
          {canEdit && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setReviewOpen(true)}
              >
                <CalendarCheck className="h-4 w-4" />
                Mark Reviewed
              </Button>
              <Button asChild size="sm" className="gap-1.5">
                <Link to={`/pre-plans/${plan._id}/edit`}>
                  <Pencil className="h-4 w-4" />
                  Edit
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <PageTabs
        tabs={DETAIL_TABS.map((t) =>
          t.key === "pages" && plan.pages.length > 0
            ? { ...t, label: `Extra Sheets (${plan.pages.length})` }
            : t,
        )}
        activeTab={activeTab}
        onChange={handleTabChange}
        ariaLabel="Pre-plan sections"
      />

      {/* Tab Content */}
      <div
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
      >
        {activeTab === "summary" && (
          <div className="space-y-4">
            {/* Highlighted Special Warnings Banner */}
            {plan.specialInfo.some((s) => s.highlight) && (
              <div className="rounded-lg border border-red-300 bg-red-50 dark:border-red-800/70 dark:bg-red-950/40 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4" />
                  Critical Pre-Plan Warnings
                </div>
                {plan.specialInfo
                  .filter((s) => s.highlight)
                  .map((item, idx) => (
                    <p
                      key={idx}
                      className="text-sm font-semibold text-red-800 dark:text-red-200"
                    >
                      {item.text}
                    </p>
                  ))}
              </div>
            )}

            {/* Quick Tactical Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card>
                <CardContent className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1">
                    <KeyRound className="h-3.5 w-3.5" />
                    Keys ({plan.hasKeys ? "Y" : "N"})
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded font-bold text-xs text-white ${
                        plan.hasKeys ? "bg-red-600" : "bg-neutral-500"
                      }`}
                    >
                      {plan.hasKeys ? "Y" : "N"}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{pegDisplay}</div>
                      {keyItems.length > 0 && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {keyItems.join(" / ")}
                        </div>
                      )}
                    </div>
                  </div>
                  {plan.linkedKey && (
                    <Link
                      to="/keys"
                      className="inline-block text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Key Register: {plan.linkedKey.pegNumber}
                    </Link>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                    Alarm &amp; ASE
                  </div>
                  <div className="text-sm font-bold text-red-700 dark:text-red-400">
                    {plan.alarmNumber || "N/A"}
                  </div>
                  <div className="text-xs font-medium truncate">
                    {plan.isAlarmedPremises && plan.aseNumber
                      ? plan.aseNumber
                      : "NOT AN ALARMED PREMISES"}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                    {plan.accessCodeLabel || "DOOR CODES"}
                  </div>
                  <div className="text-sm font-bold font-mono">
                    {plan.doorCodes || "-"}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {plan.businessType || "-"}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                    FIP &amp; Detection
                  </div>
                  <div className="text-sm font-bold leading-snug">
                    {plan.fipLocation.trim() ||
                      (plan.isAlarmedPremises ? "-" : "NOT ALARMED")}
                  </div>
                  {activeAlarmTypes.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {activeAlarmTypes.map((t) => (
                        <Badge key={t} variant="secondary" className="text-[10px] px-1.5 py-0">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Appliances & Escalation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Flame className="h-4 w-4 text-red-600" />
                    Appliances On Scene
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-2 text-sm">
                  <div className="grid grid-cols-3 gap-2 border-b pb-1.5">
                    <span className="font-semibold text-xs uppercase text-muted-foreground">
                      Pumper
                    </span>
                    <span className="col-span-2 font-medium">
                      {plan.appliances.pumper || "-"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-b pb-1.5">
                    <span className="font-semibold text-xs uppercase text-muted-foreground">
                      2nd Pump
                    </span>
                    <span className="col-span-2 font-medium">
                      {plan.appliances.secondPump || "-"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="font-semibold text-xs uppercase text-muted-foreground">
                      3rd Pump
                    </span>
                    <span className="col-span-2 font-medium">
                      {plan.appliances.thirdPump || "-"}
                    </span>
                  </div>
                  {(plan.appliances.extra ?? []).map((ex, i) => (
                    <div key={i} className="grid grid-cols-3 gap-2 border-t pt-1.5">
                      <span className="font-semibold text-xs uppercase text-muted-foreground">
                        {ex.label}
                      </span>
                      <span className="col-span-2 font-medium">{ex.location}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold">
                    Escalation Considerations
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-1.5 text-sm">
                  {[
                    ["Pumpers / Tankers", plan.escalation.pumpersTankers],
                    ["Aerials", plan.escalation.aerials],
                    ["MCV / FCV", plan.escalation.mcvFcv],
                    ["Specialist", plan.escalation.specialistAppliance],
                    ["Staging Area", plan.escalation.stagingArea],
                    ["Road Closures", plan.escalation.roadClosures],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="grid grid-cols-3 gap-2 border-b last:border-b-0 pb-1 last:pb-0">
                      <span className="text-xs font-semibold text-muted-foreground">{lbl}</span>
                      <span className="col-span-2">{val || "-"}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Services, Water Supply, Occupancy, Contacts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Wrench className="h-4 w-4 text-blue-600" />
                    Services &amp; Isolation
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-1.5 text-sm">
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Main Switchboard</span>
                    <span className="col-span-2">{plan.services.mainSwitchBoard || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Gas Isolation</span>
                    <span className="col-span-2">{plan.services.gasIsolation || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Water Isolation</span>
                    <span className="col-span-2">{plan.services.waterIsolation || "-"}</span>
                  </div>
                  {plan.services.solarPvIsolation && (
                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">PV / Solar</span>
                      <span className="col-span-2">{plan.services.solarPvIsolation}</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Droplets className="h-4 w-4 text-cyan-600" />
                    Water Supply
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-1.5 text-sm">
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Primary Main</span>
                    <span className="col-span-2">{plan.waterSupply.primaryMain || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Secondary Main</span>
                    <span className="col-span-2">{plan.waterSupply.secondaryMain || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Ring Main</span>
                    <span className="col-span-2">{plan.waterSupply.ringMain || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Other</span>
                    <span className="col-span-2">{plan.waterSupply.other || "-"}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-purple-600" />
                    Occupancy
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded border p-2.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
                      Staff (BH / AH)
                    </div>
                    <div className="font-semibold mt-0.5">
                      {plan.occupancy.staffBh || "-"} / {plan.occupancy.staffAh || "-"}
                    </div>
                  </div>
                  <div className="rounded border p-2.5">
                    <div className="text-[11px] font-semibold text-muted-foreground">
                      {plan.occupancy.occupantLabel || "Client"} (BH / AH)
                    </div>
                    <div className="font-semibold mt-0.5">
                      {plan.occupancy.occupantsBh || "-"} / {plan.occupancy.occupantsAh || "-"}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-green-600" />
                    Contacts
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-1.5 text-sm">
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Business Hours</span>
                    <span className="col-span-2 whitespace-pre-line">{plan.contacts.businessHours || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">After Hours</span>
                    <span className="col-span-2 whitespace-pre-line">{plan.contacts.afterHours || "-"}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Security</span>
                    <span className="col-span-2 whitespace-pre-line">{plan.contacts.security || "-"}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Hazards */}
            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  Hazards ({plan.hazards.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0 space-y-2">
                {plan.hazards.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No specific hazards listed.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b text-xs text-muted-foreground text-left">
                          <th className="py-1.5 pr-3">Product</th>
                          <th className="py-1.5 pr-3">Quantity</th>
                          <th className="py-1.5 pr-3">Location</th>
                          <th className="py-1.5">HB76 #</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.hazards.map((h, i) => (
                          <tr key={i} className="border-b last:border-b-0">
                            <td className="py-1.5 pr-3 font-semibold">{h.product}</td>
                            <td className="py-1.5 pr-3">{h.quantity || "-"}</td>
                            <td className="py-1.5 pr-3">{h.location}</td>
                            <td className="py-1.5 font-mono">{h.hb76 || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {plan.hazardsNote && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                    {plan.hazardsNote}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Photos + Map Preview */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plan.showFirePanelSection && (
                <Card>
                  <CardHeader className="py-3 px-4">
                    <CardTitle className="text-sm font-semibold">View of Fire Panel</CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 pt-0 space-y-2">
                    {plan.firePanelCaption && (
                      <p className="text-xs font-medium text-muted-foreground">
                        {plan.firePanelCaption}
                      </p>
                    )}
                    {plan.firePanelPhotos.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No fire panel photos</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {plan.firePanelPhotos.map((p, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() =>
                              p.url && setLightboxPhoto({ url: p.url, caption: p.caption })
                            }
                            className="rounded border overflow-hidden hover:border-primary transition-colors text-left"
                          >
                            {p.url && (
                              <img
                                src={p.url}
                                alt={p.caption || "Fire panel"}
                                className="h-36 w-full object-cover"
                              />
                            )}
                            {p.caption && (
                              <div className="p-1 text-[11px] truncate font-medium">
                                {p.caption}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold">Street View of Premise</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0 space-y-2">
                  {plan.streetViewCaption && (
                    <p className="text-xs font-medium text-muted-foreground">
                      {plan.streetViewCaption}
                    </p>
                  )}
                  {plan.streetViewPhotos.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">No street view photos</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {plan.streetViewPhotos.map((p, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            p.url && setLightboxPhoto({ url: p.url, caption: p.caption })
                          }
                          className="rounded border overflow-hidden hover:border-primary transition-colors text-left"
                        >
                          {p.url && (
                            <img
                              src={p.url}
                              alt={p.caption || "Street view"}
                              className="h-36 w-full object-cover"
                            />
                          )}
                          {p.caption && (
                            <div className="p-1 text-[11px] truncate font-medium">
                              {p.caption}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {activeTab === "map" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
              <div className="flex items-center gap-2">
                <MapIcon className="h-4 w-4 text-primary" />
                <div>
                  <div className="text-sm font-semibold">Interactive Tactical Site Map</div>
                  <div className="text-xs text-muted-foreground">
                    {plan.map
                      ? `${plan.map.annotations.length} tactical annotations · Zoom ${plan.map.zoom.toFixed(1)}`
                      : "No saved map yet - switch to Edit Map to place hydrants, FIP, routes, and hazard zones."}
                  </div>
                </div>
              </div>

              {canEdit && (
                <div className="flex items-center gap-2">
                  <Switch
                    id="toggle-map-edit"
                    checked={mapEditMode}
                    onCheckedChange={setMapEditMode}
                  />
                  <Label htmlFor="toggle-map-edit" className="text-xs font-medium cursor-pointer">
                    Edit &amp; Annotate Map
                  </Label>
                </div>
              )}
            </div>

            <Suspense
              fallback={
                <div className="flex items-center justify-center h-80 rounded-lg border bg-card">
                  <Spinner className="size-8 text-muted-foreground" />
                </div>
              }
            >
              <LazyMapCanvas
                prePlanId={plan._id}
                premisesName={plan.premisesName}
                address={plan.address}
                initialMap={plan.map}
                mode={canEdit && mapEditMode ? "edit" : "view"}
                onSaved={() => setMapEditMode(false)}
              />
            </Suspense>
          </div>
        )}

        {activeTab === "print" && (
          <div className="space-y-4">
            <div className="rounded-lg border bg-card p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="font-semibold">A3 Landscape Pack Preview</span>
                <span className="text-muted-foreground ml-2 text-xs">
                  Page 1 summary + {plan.map?.enabled && plan.map?.includeInPrint ? "Page 2 tactical map + " : ""}
                  {plan.pages.length} extra sheet{plan.pages.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPdf()}
                >
                  {exportingPdf ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Download A3 PDF
                </Button>
                <Button asChild size="sm" className="gap-1.5">
                  <Link to={`/pre-plans/${plan._id}/print`}>
                    <Printer className="h-4 w-4" />
                    Open Print View
                  </Link>
                </Button>
              </div>
            </div>

            <ScaledA3Preview plan={plan} />
          </div>
        )}

        {activeTab === "pages" && (
          <SupplementaryPagesManager
            prePlanId={plan._id}
            pages={plan.pages}
            canEdit={canEdit}
          />
        )}

        {activeTab === "history" && (
          <div className="space-y-4">
            {/* Review Stamp + Lifecycle Actions */}
            <Card>
              <CardHeader className="py-3 px-4 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm font-semibold">
                  Review Status &amp; Lifecycle
                </CardTitle>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => setReviewOpen(true)}
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      Mark Reviewed
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => void handleDuplicate()}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicate
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => void handleToggleArchive()}
                    >
                      {plan.status === "archived" ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => setDeleteConfirmOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded border p-2.5">
                  <div className="text-xs text-muted-foreground">Date Checked</div>
                  <div className="font-semibold mt-0.5">
                    {formatPrePlanDate(plan.dateChecked) || "-"}
                  </div>
                </div>
                <div className="rounded border p-2.5">
                  <div className="text-xs text-muted-foreground">Checked By</div>
                  <div className="font-semibold mt-0.5">{plan.checkedByName || "-"}</div>
                </div>
                <div className="rounded border p-2.5">
                  <div className="text-xs text-muted-foreground">Review Date</div>
                  <div className="font-semibold mt-0.5">
                    {formatPrePlanDate(plan.reviewDate) || "-"}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Audit Log */}
            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <History className="h-4 w-4 text-muted-foreground" />
                  Change History
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0">
                {audit === undefined ? (
                  <Spinner className="size-5 text-muted-foreground" />
                ) : audit.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recorded audit events.</p>
                ) : (
                  <div className="divide-y">
                    {audit.map((entry) => (
                      <div
                        key={entry._id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <div>
                          <span className="font-medium">{entry.summary}</span>
                          <span className="text-xs text-muted-foreground ml-2">
                            by {entry.actorName}
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(entry.createdAt).toLocaleString("en-AU")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Modals */}
      {canEdit && (
        <>
          <PrePlanReviewDialog
            open={reviewOpen}
            onOpenChange={setReviewOpen}
            prePlanId={plan._id}
            premisesName={plan.premisesName}
            initialCheckedByName={plan.checkedByName}
            initialCheckedByUserId={plan.checkedByUserId}
            initialCirculated={plan.circulated}
          />
          <ConfirmDialog
            open={deleteConfirmOpen}
            onOpenChange={setDeleteConfirmOpen}
            title="Permanently delete pre-plan?"
            description={`This will permanently delete "${plan.premisesName}", its tactical map, supplementary sheets, and all uploaded photos.`}
            confirmLabel="Delete Forever"
            tone="destructive"
            onConfirm={handleDelete}
          />
        </>
      )}

      <Dialog open={Boolean(lightboxPhoto)} onOpenChange={() => setLightboxPhoto(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">
            {lightboxPhoto?.caption || "Photo Preview"}
          </DialogTitle>
          {lightboxPhoto && (
            <div className="space-y-2">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.caption || "Preview"}
                className="w-full max-h-[80vh] object-contain rounded"
              />
              {lightboxPhoto.caption && (
                <p className="text-sm font-medium text-center pb-1">
                  {lightboxPhoto.caption}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
