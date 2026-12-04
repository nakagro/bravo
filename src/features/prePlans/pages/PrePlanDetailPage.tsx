import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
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
  EllipsisVertical,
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
import { EmptyState } from "@/components/shared/EmptyState";
import { PageTabs } from "@/components/shared/PageTabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toastError } from "@/lib/errors";
import {
  formatPrePlanDate,
  getReviewState,
  PRE_PLAN_STATUS_META,
} from "../constants";
import { PrePlanReviewDialog } from "../components/PrePlanReviewDialog";
import { ScaledA3Preview } from "../components/ScaledA3Preview";
import { SupplementaryPagesManager } from "../components/SupplementaryPagesManager";
import { splitContactPhoneLinks } from "../utils/phoneLinks";

const LazyMapCanvas = lazy(() =>
  import("../map/PrePlanMapCanvas").then((m) => ({ default: m.PrePlanMapCanvas })),
);

type DetailTab = "summary" | "map" | "print" | "pages" | "history";

const DETAIL_TABS: Array<{ key: DetailTab; label: string }> = [
  { key: "summary", label: "Summary" },
  { key: "map", label: "Map" },
  { key: "print", label: "Print" },
  { key: "pages", label: "Sheets" },
  { key: "history", label: "History" },
];

function KeyValueRows({
  rows,
}: {
  rows: Array<{ label: string; value?: ReactNode }>;
}) {
  return (
    <div className="divide-y divide-border/60 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-3 gap-2 py-1.5 first:pt-0 last:pb-0">
          <span className="text-xs font-medium text-muted-foreground">{row.label}</span>
          <span className="col-span-2 min-w-0 break-words font-medium">{row.value || "-"}</span>
        </div>
      ))}
    </div>
  );
}

function ContactTextWithLinks({ text }: { text?: string }) {
  const value = text?.trim();
  if (!value) return <>-</>;
  const segments = splitContactPhoneLinks(value);
  return (
    <span className="whitespace-pre-line">
      {segments.map((seg, idx) =>
        seg.kind === "phone" ? (
          <a
            key={idx}
            href={seg.href}
            className="whitespace-nowrap font-medium underline decoration-muted-foreground/50 underline-offset-2 hover:text-primary"
          >
            {seg.label}
          </a>
        ) : (
          <span key={idx}>{seg.value}</span>
        ),
      )}
    </span>
  );
}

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
      <div className="space-y-4 max-w-5xl" data-component="PrePlanDetailPage">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-28 rounded-md" />
          <Skeleton className="h-9 w-24 rounded-md" />
        </div>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-md" />
        <Skeleton className="h-28 w-full rounded-lg" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-44 rounded-lg" />
          <Skeleton className="h-44 rounded-lg" />
        </div>
      </div>
    );
  }

  if (plan === null) {
    return (
      <div className="max-w-5xl" data-component="PrePlanDetailPage">
        <EmptyState
          icon={<MapIcon />}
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

  const statusMeta = PRE_PLAN_STATUS_META[plan.status];
  const reviewState = getReviewState(plan.reviewDate, nowMs);
  const showReviewBadge =
    reviewState.kind === "overdue" ||
    reviewState.kind === "due_soon" ||
    reviewState.kind === "unset";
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

  const highlightedWarnings = plan.specialInfo.filter((s) => s.highlight);
  const siteNotes = plan.specialInfo.filter((s) => !s.highlight);
  const hasChemicalManifestPage = plan.pages.some((p) => p.layout === "chemical-manifest");

  const applianceRows = [
    { label: "Pumper", value: plan.appliances.pumper },
    { label: "2nd Pump", value: plan.appliances.secondPump },
    { label: "3rd Pump", value: plan.appliances.thirdPump },
    ...(plan.appliances.extra ?? []).map((ex) => ({
      label: ex.label,
      value: ex.location,
    })),
  ];

  const escalationRows = [
    { label: "Pumpers / Tankers", value: plan.escalation.pumpersTankers },
    { label: "Aerials", value: plan.escalation.aerials },
    { label: "MCV / FCV", value: plan.escalation.mcvFcv },
    { label: "Specialist", value: plan.escalation.specialistAppliance },
    { label: "Staging Area", value: plan.escalation.stagingArea },
    { label: "Road Closures", value: plan.escalation.roadClosures },
  ];

  const serviceRows = [
    { label: "Main Switchboard", value: plan.services.mainSwitchBoard },
    { label: "Gas Isolation", value: plan.services.gasIsolation },
    { label: "Water Isolation", value: plan.services.waterIsolation },
    ...(plan.services.solarPvIsolation
      ? [{ label: "PV / Solar", value: plan.services.solarPvIsolation }]
      : []),
  ];

  const waterSupplyRows = [
    { label: "Primary Main", value: plan.waterSupply.primaryMain },
    { label: "Secondary Main", value: plan.waterSupply.secondaryMain },
    { label: "Ring Main", value: plan.waterSupply.ringMain },
    { label: "Other", value: plan.waterSupply.other },
  ];

  const contactRows = [
    { label: "Business Hours", value: <ContactTextWithLinks text={plan.contacts.businessHours} /> },
    { label: "After Hours", value: <ContactTextWithLinks text={plan.contacts.afterHours} /> },
    { label: "Security", value: <ContactTextWithLinks text={plan.contacts.security} /> },
  ];

  return (
    <div className="space-y-4 max-w-5xl" data-component="PrePlanDetailPage">
      {/* Top Utility Bar (matches EventDetailPage) */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/pre-plans"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Pre-Plans
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          {canEdit ? (
            <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5">
              <Link to={`/pre-plans/${plan._id}/edit`}>
                <Pencil className="h-4 w-4" />
                Edit
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 gap-1.5"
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
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-input bg-background text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`More options for ${plan.premisesName}`}
            >
              <EllipsisVertical className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem
                disabled={exportingPdf}
                onSelect={() => void handleDownloadPdf()}
              >
                {exportingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Download A3 PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate(`/pre-plans/${plan._id}/print`)}>
                <Printer className="h-4 w-4" />
                Print A3
              </DropdownMenuItem>
              {canEdit && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setReviewOpen(true)}>
                    <CalendarCheck className="h-4 w-4" />
                    Mark Reviewed
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleDuplicate()}>
                    <Copy className="h-4 w-4" />
                    Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleToggleArchive()}>
                    {plan.status === "archived" ? (
                      <>
                        <ArchiveRestore className="h-4 w-4" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4" />
                        Archive
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => setDeleteConfirmOpen(true)}
                    className="text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Premises Identity Header */}
      <div className="space-y-1.5 min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight">
          {plan.premisesName}
        </h1>
        <p className="text-sm text-muted-foreground">
          {plan.address}
          {plan.brigadeArea ? ` · ${plan.brigadeArea}` : ""}
          {plan.responseCode ? ` · Response ${plan.responseCode}` : ""}
        </p>
        {(plan.businessType || plan.mapRef || plan.status !== "active" || showReviewBadge) && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
            {plan.businessType && <span>{plan.businessType}</span>}
            {plan.mapRef && (
              <Badge variant="outline" className="font-mono whitespace-nowrap">
                Map Ref {plan.mapRef}
              </Badge>
            )}
            {plan.status !== "active" && (
              <Badge tone={statusMeta.tone} className="whitespace-nowrap">
                {statusMeta.label}
              </Badge>
            )}
            {showReviewBadge && (
              <Badge tone={reviewState.tone} className="whitespace-nowrap">
                {reviewState.label}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <PageTabs
        tabs={DETAIL_TABS.map((t) =>
          t.key === "pages" && plan.pages.length > 0
            ? { ...t, label: `Sheets (${plan.pages.length})` }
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
            {highlightedWarnings.length > 0 && (
              <div className="rounded-lg border border-red-300 bg-red-50 dark:border-red-800/70 dark:bg-red-950/40 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Critical Warnings
                </div>
                {highlightedWarnings.map((item, idx) => (
                  <p
                    key={idx}
                    className="text-sm font-semibold text-red-800 dark:text-red-200"
                  >
                    {item.text}
                  </p>
                ))}
              </div>
            )}

            {/* Unified 2x2 / 4-col Key Facts Card */}
            <Card>
              <CardContent className="p-0 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
                <div className="p-3 space-y-1 border-r border-border sm:border-r-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                    <KeyRound className="h-3.5 w-3.5" />
                    Keys
                  </div>
                  {plan.hasKeys ? (
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex h-5 px-1.5 items-center justify-center rounded bg-red-600 font-bold text-[11px] text-white shrink-0">
                          Y
                        </span>
                        <span className="text-sm font-bold truncate">{pegDisplay}</span>
                      </div>
                      {keyItems.length > 0 && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {keyItems.join(" / ")}
                        </div>
                      )}
                      {plan.linkedKey && (
                        <Link
                          to="/keys"
                          className="inline-block text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Key Register: {plan.linkedKey.pegNumber}
                        </Link>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">None</div>
                  )}
                </div>

                <div className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Alarm / ASE
                  </div>
                  {plan.isAlarmedPremises ? (
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold text-red-700 dark:text-red-400">
                        {plan.alarmNumber || "-"}
                      </div>
                      <div className="text-xs font-medium break-words">
                        {plan.aseNumber || "No ASE listed"}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">Not alarmed</div>
                  )}
                </div>

                <div className="p-3 space-y-1 border-r border-border sm:border-r-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {plan.accessCodeLabel || "Door Codes"}
                  </div>
                  {plan.doorCodes?.trim() ? (
                    <div className="text-sm font-bold font-mono break-words">{plan.doorCodes}</div>
                  ) : (
                    <div className="text-sm text-muted-foreground">None</div>
                  )}
                </div>

                <div className="p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    FIP &amp; Detection
                  </div>
                  <div className="text-sm font-semibold leading-snug">
                    {plan.fipLocation.trim() ||
                      (plan.isAlarmedPremises ? "-" : "None")}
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
                </div>
              </CardContent>
            </Card>

            {/* Additional non-highlighted site notes */}
            {siteNotes.length > 0 && (
              <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5 text-sm space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Site Notes
                </div>
                {siteNotes.map((item, idx) => (
                  <p key={idx} className="text-foreground">
                    {item.text}
                  </p>
                ))}
              </div>
            )}

            {/* Appliances & Escalation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Flame className="h-4 w-4 text-muted-foreground" />
                    Appliances On Scene
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <KeyValueRows rows={applianceRows} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold">
                    Escalation Considerations
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <KeyValueRows rows={escalationRows} />
                </CardContent>
              </Card>
            </div>

            {/* Services, Water Supply, Occupancy, Contacts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Wrench className="h-4 w-4 text-muted-foreground" />
                    Services &amp; Isolation
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <KeyValueRows rows={serviceRows} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Droplets className="h-4 w-4 text-muted-foreground" />
                    Water Supply
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <KeyValueRows rows={waterSupplyRows} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    Occupancy
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <div className="grid grid-cols-2 divide-x divide-border text-sm">
                    <div className="pr-3">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        Staff (BH / AH)
                      </div>
                      <div className="font-semibold mt-0.5 tabular-nums">
                        {plan.occupancy.staffBh || "-"} / {plan.occupancy.staffAh || "-"}
                      </div>
                    </div>
                    <div className="pl-3">
                      <div className="text-[11px] font-semibold text-muted-foreground">
                        {plan.occupancy.occupantLabel || "Client"} (BH / AH)
                      </div>
                      <div className="font-semibold mt-0.5 tabular-nums">
                        {plan.occupancy.occupantsBh || "-"} / {plan.occupancy.occupantsAh || "-"}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="py-3 px-4">
                  <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    Contacts
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4 pt-0">
                  <KeyValueRows rows={contactRows} />
                </CardContent>
              </Card>
            </div>

            {/* Hazards */}
            <Card>
              <CardHeader className="py-3 px-4 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-muted-foreground" />
                  Hazards ({plan.hazards.length})
                </CardTitle>
                {hasChemicalManifestPage && (
                  <button
                    type="button"
                    onClick={() => handleTabChange("pages")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Full chemical manifest
                  </button>
                )}
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0 space-y-2">
                {plan.hazards.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No specific hazards listed.</p>
                ) : (
                  <>
                    {/* Mobile stacked hazard rows */}
                    <div className="divide-y divide-border/60 sm:hidden">
                      {plan.hazards.map((h, i) => (
                        <div key={i} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold leading-snug">{h.product}</span>
                            {h.hb76 && h.hb76.toUpperCase() !== "N/A" && (
                              <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                                HB76 {h.hb76}
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {h.location || "-"}
                            {h.quantity && h.quantity !== "-" ? ` · Qty ${h.quantity}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop/tablet 4-column table */}
                    <div className="hidden sm:block overflow-x-auto">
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
                  </>
                )}
                {plan.hazardsNote && (
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                    {plan.hazardsNote}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Photos Preview */}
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
                      <div
                        className={`grid gap-2 ${
                          plan.firePanelPhotos.length === 1 ? "grid-cols-1" : "grid-cols-2"
                        }`}
                      >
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
                                className="h-40 w-full object-cover"
                              />
                            )}
                            {p.caption && (
                              <div className="p-1.5 text-[11px] truncate font-medium">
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
                    <div
                      className={`grid gap-2 ${
                        plan.streetViewPhotos.length === 1 ? "grid-cols-1" : "grid-cols-2"
                      }`}
                    >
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
                              className="h-40 w-full object-cover"
                            />
                          )}
                          {p.caption && (
                            <div className="p-1.5 text-[11px] truncate font-medium">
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
              canEdit={canEdit}
              mode={canEdit && mapEditMode ? "edit" : "view"}
              onModeChange={(nextMode) => setMapEditMode(nextMode === "edit")}
              onSaved={() => setMapEditMode(false)}
            />
          </Suspense>
        )}

        {activeTab === "print" && (
          <div className="space-y-4">
            <div className="rounded-lg border bg-card p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <span className="font-semibold">A3 Landscape Pack</span>
                <span className="text-muted-foreground ml-2 text-xs">
                  Page 1 + {plan.map?.enabled && plan.map?.includeInPrint ? "Map + " : ""}
                  {plan.pages.length} extra sheet{plan.pages.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-10 gap-1.5"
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
                <Button asChild size="sm" className="min-h-10 gap-1.5">
                  <Link to={`/pre-plans/${plan._id}/print`}>
                    <Printer className="h-4 w-4" />
                    Print View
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
            {/* Review Stamp Metadata */}
            <Card>
              <CardHeader className="py-3 px-4 flex flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm font-semibold">Review Stamp</CardTitle>
                <Badge tone={reviewState.tone} className="whitespace-nowrap">
                  {reviewState.label}
                </Badge>
              </CardHeader>
              <CardContent className="px-4 pb-4 pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border text-sm">
                  <div className="py-2 sm:py-0 sm:pr-4">
                    <div className="text-xs text-muted-foreground">Date Checked</div>
                    <div className="font-semibold mt-0.5 tabular-nums">
                      {formatPrePlanDate(plan.dateChecked) || "-"}
                    </div>
                  </div>
                  <div className="py-2 sm:py-0 sm:px-4">
                    <div className="text-xs text-muted-foreground">Checked By</div>
                    <div className="font-semibold mt-0.5">{plan.checkedByName || "-"}</div>
                  </div>
                  <div className="py-2 sm:py-0 sm:pl-4">
                    <div className="text-xs text-muted-foreground">Next Review Date</div>
                    <div className="font-semibold mt-0.5 tabular-nums">
                      {formatPrePlanDate(plan.reviewDate) || "-"}
                    </div>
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
                  <div className="space-y-2 py-1">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-5 w-1/2" />
                  </div>
                ) : audit.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recorded audit events.</p>
                ) : (
                  <div className="divide-y">
                    {audit.map((entry) => (
                      <div
                        key={entry._id}
                        className="py-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm"
                      >
                        <div>
                          <span className="font-medium">{entry.summary}</span>
                          <span className="text-xs text-muted-foreground block sm:inline sm:ml-2">
                            by {entry.actorName}
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums">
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
