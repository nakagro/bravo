import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarCheck,
  ChevronRight,
  Copy,
  Download,
  EllipsisVertical,
  History,
  KeyRound,
  Loader2,
  Map as MapIcon,
  Pencil,
  Phone,
  Printer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { PrePlanContactPerson } from "../types";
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
import { formatDate, formatDateTime } from "@/lib/dateFormat";
import { toastError } from "@/lib/errors";
import { statusToneDotClasses, statusToneTextClasses } from "@/lib/statusTone";
import { cn } from "@/lib/utils";
import {
  formatPrePlanDate,
  getReviewState,
  PRE_PLAN_STATUS_META,
} from "../constants";
import { PrePlanReviewDialog } from "../components/PrePlanReviewDialog";
import { ScaledA3Preview } from "../components/ScaledA3Preview";
import { SupplementaryPagesManager } from "../components/SupplementaryPagesManager";
import {
  getReviewNotice,
  isBlankValue,
  mergeRowsWithSameValue,
  toDisplayCase,
  withoutBlankRows,
} from "../utils/display";
import {
  CONTACT_GROUPS,
  contactPeople,
  formatContactLines,
  occupantTypes,
  phoneHref,
} from "../utils/occupancyContacts";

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
    <dl className="divide-y divide-border border-t border-border text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex flex-col gap-0.5 py-2 sm:grid sm:grid-cols-[minmax(6.5rem,38%)_1fr] sm:gap-3"
        >
          {/* Phones stack the label above the value so both get the full width. */}
          <dt className="text-xs text-muted-foreground sm:text-sm">{row.label}</dt>
          <dd className="min-w-0 break-words">{row.value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A plain heading and content: plan sections read as one document, not a stack of boxes. */
function SummarySection({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {count !== undefined && count > 0 && (
          <Badge variant="secondary" className="tabular-nums">
            {count}
          </Badge>
        )}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/**
 * Quick-reference facts (access, contacts...). A boxed panel in the desktop
 * right-hand column; on narrower screens, where it sits among the other
 * sections, it drops the box and reads like a SummarySection.
 */
function RailPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="border-0 bg-transparent shadow-none lg:border lg:bg-card lg:shadow">
      <CardContent className="p-0 lg:p-4">
        <h2 className="mb-2 text-base font-semibold lg:text-sm">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

type PlanPhoto = { url?: string | null; caption?: string };

function PhotoSection({
  title,
  caption,
  photos,
  fallbackAlt,
  onOpen,
}: {
  title: string;
  caption?: string;
  photos: PlanPhoto[];
  fallbackAlt: string;
  onOpen: (photo: { url: string; caption?: string }) => void;
}) {
  return (
    <SummarySection title={title}>
      {caption && <p className="mb-2 text-sm text-muted-foreground">{caption}</p>}
      {photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No photos</p>
      ) : (
        <div className={cn("grid gap-2", photos.length > 1 && "grid-cols-2")}>
          {photos.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => p.url && onOpen({ url: p.url, caption: p.caption })}
              className="overflow-hidden rounded-md border text-left transition-colors hover:border-primary"
            >
              {p.url && (
                <img src={p.url} alt={p.caption || fallbackAlt} className="h-44 w-full object-cover" />
              )}
              {p.caption && <div className="truncate p-1.5 text-sm">{p.caption}</div>}
            </button>
          ))}
        </div>
      )}
    </SummarySection>
  );
}

/** "BH 2 · AH 0" from business-hours / after-hours counts; blank when neither is set. */
function formatBhAh(bh?: string, ah?: string): string | undefined {
  const parts = [
    !isBlankValue(bh) ? `BH ${bh!.trim()}` : null,
    !isBlankValue(ah) ? `AH ${ah!.trim()}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

/** Each contact on its own line, the number as a call button big enough to hit from a truck. */
function ContactCallList({ people }: { people: PrePlanContactPerson[] }) {
  if (people.length === 0) return <>-</>;
  return (
    <span className="block space-y-2">
      {people.map((person, idx) => {
        const href = phoneHref(person.phone);
        return (
          <span key={idx} className="block space-y-1">
            {person.name && <span className="block">{person.name}</span>}
            {href ? (
              <Button
                asChild
                variant="outline"
                className="h-11 w-full justify-start gap-2 font-medium tabular-nums lg:h-9"
              >
                <a href={href} aria-label={`Call ${person.name ? `${person.name}, ` : ""}${person.phone}`}>
                  <Phone className="size-4 text-muted-foreground" />
                  {person.phone}
                </a>
              </Button>
            ) : (
              person.phone && <span className="block">{person.phone}</span>
            )}
          </span>
        );
      })}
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
      <div className="space-y-4" data-component="PrePlanDetailPage">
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
      <div data-component="PrePlanDetailPage">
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
  const reviewNotice = getReviewNotice(plan.reviewDate, nowMs);
  const pegDisplay = plan.keyPegLabel || plan.linkedKey?.pegNumber || "";
  const keyItems =
    plan.keyItemsSummary && plan.keyItemsSummary.length > 0
      ? plan.keyItemsSummary
      : plan.linkedKey?.itemTypes ?? [];

  const activeAlarmTypes = [
    plan.alarmTypes.smoke && "Smoke",
    plan.alarmTypes.thermal && "Thermal",
    plan.alarmTypes.sprinkler && "Sprinkler",
    plan.alarmTypes.vesda && "VESDA",
    plan.alarmTypes.gasSuppression && "Gas suppression",
  ].filter(Boolean) as string[];

  const highlightedWarnings = plan.specialInfo.filter((s) => s.highlight);
  const siteNotes = plan.specialInfo.filter((s) => !s.highlight);
  const hasChemicalManifestPage = plan.pages.some((p) => p.layout === "chemical-manifest");
  const showHazardQuantity = plan.hazards.some((h) => !isBlankValue(h.quantity));

  // Imported plans store most fields in capitals; screen values share one casing.
  const displayCased = (rows: Array<{ label: string; value?: string }>) =>
    rows.map((row) => ({ label: row.label, value: toDisplayCase(row.value) }));

  const applianceRows = displayCased(withoutBlankRows([
    { label: "Pumper", value: plan.appliances.pumper },
    { label: "2nd pump", value: plan.appliances.secondPump },
    { label: "3rd pump", value: plan.appliances.thirdPump },
    ...(plan.appliances.extra ?? []).map((ex) => ({ label: ex.label, value: ex.location })),
  ]));

  // Rows that say the same thing collapse into one ("Pumpers / Tankers, Aerials: Main carpark").
  const escalationRows = displayCased(mergeRowsWithSameValue([
    { label: "Pumpers / Tankers", value: plan.escalation.pumpersTankers },
    { label: "Aerials", value: plan.escalation.aerials },
    { label: "MCV / FCV", value: plan.escalation.mcvFcv },
    { label: "Specialist", value: plan.escalation.specialistAppliance },
    { label: "Staging area", value: plan.escalation.stagingArea },
    { label: "Road closures", value: plan.escalation.roadClosures },
  ]));

  const waterAndIsolationRows = displayCased(withoutBlankRows([
    { label: "Primary main", value: plan.waterSupply.primaryMain },
    { label: "Secondary main", value: plan.waterSupply.secondaryMain },
    { label: "Ring main", value: plan.waterSupply.ringMain },
    { label: "Other water", value: plan.waterSupply.other },
    { label: "Main switchboard", value: plan.services.mainSwitchBoard },
    { label: "Gas isolation", value: plan.services.gasIsolation },
    { label: "Water isolation", value: plan.services.waterIsolation },
    { label: "PV / solar", value: plan.services.solarPvIsolation },
  ]));

  // The same person for business and after hours shows once.
  const peopleByText = new Map<string, PrePlanContactPerson[]>();
  const contactRows = mergeRowsWithSameValue(
    CONTACT_GROUPS.map(({ key, label }) => {
      const people = contactPeople(plan.contacts, key);
      const text = formatContactLines(people);
      peopleByText.set(text, people);
      return { label: label.charAt(0) + label.slice(1).toLowerCase(), value: text };
    }),
  );

  const occupancyRows = withoutBlankRows([
    { label: "Staff", value: formatBhAh(plan.occupancy.staffBh, plan.occupancy.staffAh) },
    ...occupantTypes(plan.occupancy).map((o) => ({ label: o.label || "Other", value: formatBhAh(o.bh, o.ah) })),
  ]);

  const siteDetailRows = withoutBlankRows<ReactNode>([
    { label: "Type", value: toDisplayCase(plan.businessType) },
    { label: "Melway", value: plan.mapRef },
    { label: "Brigade area", value: toDisplayCase(plan.brigadeArea) },
    { label: "Response", value: plan.responseCode },
    { label: "Last reviewed", value: plan.dateChecked ? formatDate(plan.dateChecked) : undefined },
    {
      label: "Next review",
      value: plan.reviewDate ? (
        <span className={statusToneTextClasses[reviewState.tone]}>{formatDate(plan.reviewDate)}</span>
      ) : undefined,
    },
  ]);

  const accessPanel = (
    <RailPanel title="Access">
      <KeyValueRows
        rows={[
          {
            label: "Keys",
            value: plan.hasKeys ? (
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 font-semibold">
                  <KeyRound className="size-4 text-muted-foreground" />
                  {pegDisplay || "Held"}
                </span>
                {keyItems.length > 0 && (
                  <span className="block text-sm font-normal text-muted-foreground">
                    {keyItems.join(" / ")}
                  </span>
                )}
                {plan.linkedKey && (
                  <Link to="/keys" className="block text-sm font-normal underline underline-offset-2 hover:text-primary">
                    Key register
                  </Link>
                )}
              </span>
            ) : (
              <span className="text-muted-foreground">None</span>
            ),
          },
          {
            label: "Alarm / ASE",
            value: plan.isAlarmedPremises ? (
              <span>
                <span className="block font-semibold">{plan.alarmNumber || "-"}</span>
                {plan.aseNumber && <span className="block text-muted-foreground">ASE {plan.aseNumber}</span>}
              </span>
            ) : (
              <span className="text-muted-foreground">Not alarmed</span>
            ),
          },
          // Keys and alarm say "None" on purpose; an empty door code says nothing.
          ...(isBlankValue(plan.doorCodes)
            ? []
            : [
                {
                  label: toDisplayCase(plan.accessCodeLabel) || "Door codes",
                  value: <span className="font-mono font-semibold">{plan.doorCodes}</span>,
                },
              ]),
          {
            label: "Fire panel",
            value: (
              <span>
                {toDisplayCase(plan.fipLocation) || (
                  <span className="text-muted-foreground">{plan.isAlarmedPremises ? "-" : "None"}</span>
                )}
                {activeAlarmTypes.length > 0 && (
                  <span className="block text-muted-foreground">{activeAlarmTypes.join(" · ")}</span>
                )}
              </span>
            ),
          },
        ]}
      />
    </RailPanel>
  );

  const contactsPanel =
    contactRows.length > 0 ? (
      <RailPanel title="Contacts">
        <KeyValueRows
          rows={contactRows.map((row) => ({
            label: row.label,
            value: <ContactCallList people={peopleByText.get(row.value) ?? []} />,
          }))}
        />
      </RailPanel>
    ) : null;

  const occupancyPanel =
    occupancyRows.length > 0 ? (
      <RailPanel title="Occupancy">
        <KeyValueRows rows={occupancyRows} />
      </RailPanel>
    ) : null;

  const siteDetailsPanel =
    siteDetailRows.length > 0 ? (
      <RailPanel title="Site details">
        <KeyValueRows rows={siteDetailRows} />
      </RailPanel>
    ) : null;

  return (
    <div className="space-y-4" data-component="PrePlanDetailPage">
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
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="min-h-10 min-w-10"
                aria-label={`More options for ${plan.premisesName}`}
              >
                <EllipsisVertical className="h-4 w-4" />
              </Button>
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

      {/* Premises identity: name, address, and the review line only when it needs attention */}
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-gray-900 dark:text-white">
            {plan.premisesName}
          </h1>
          {plan.status !== "active" && (
            <Badge tone={statusMeta.tone} className="whitespace-nowrap">
              {statusMeta.label}
            </Badge>
          )}
        </div>
        <p className="text-base text-muted-foreground">{toDisplayCase(plan.address)}</p>
        {reviewNotice && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-sm font-semibold",
              statusToneTextClasses[reviewNotice.tone],
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", statusToneDotClasses[reviewNotice.tone])} />
              {reviewNotice.long}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="inline-flex min-h-8 items-center font-medium text-foreground hover:underline underline-offset-2"
              >
                Review now
                <ChevronRight className="size-4" />
              </button>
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
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
            {/* Main column */}
            <div className="min-w-0 space-y-6">
              {highlightedWarnings.length > 0 && (
                <div className="rounded-lg border border-red-300 bg-red-50 dark:border-red-800/70 dark:bg-red-950/40 px-4 py-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-red-700 dark:text-red-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Critical warnings
                  </div>
                  {highlightedWarnings.map((item, idx) => (
                    <p key={idx} className="text-sm sm:text-base font-semibold text-red-800 dark:text-red-200">
                      {item.text}
                    </p>
                  ))}
                </div>
              )}

              {/* Phones: access facts sit straight under the warning */}
              <div className="lg:hidden">{accessPanel}</div>

              {siteNotes.length > 0 && (
                <SummarySection title="Site notes">
                  <div className="space-y-1 border-t border-border pt-2 text-sm">
                    {siteNotes.map((item, idx) => (
                      <p key={idx}>{item.text}</p>
                    ))}
                  </div>
                </SummarySection>
              )}

              <SummarySection
                title="Hazards"
                count={plan.hazards.length}
                action={
                  hasChemicalManifestPage ? (
                    <button
                      type="button"
                      onClick={() => handleTabChange("pages")}
                      className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground"
                    >
                      Full chemical manifest
                      <ChevronRight className="size-4" />
                    </button>
                  ) : undefined
                }
              >
                {plan.hazards.length === 0 ? (
                  <p className="border-t border-border pt-2 text-sm text-muted-foreground">
                    No specific hazards listed.
                  </p>
                ) : (
                  <>
                    {/* Phones: stacked rows */}
                    <div className="divide-y divide-border border-t border-border sm:hidden">
                      {plan.hazards.map((h, i) => (
                        <div key={i} className="py-2 space-y-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold leading-snug">{h.product}</span>
                            {!isBlankValue(h.hb76) && (
                              <span className="shrink-0 font-mono text-sm text-muted-foreground">
                                {h.hb76}
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {toDisplayCase(h.location) || "-"}
                            {showHazardQuantity && !isBlankValue(h.quantity) ? ` · Qty ${h.quantity}` : ""}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Wider screens: table */}
                    <table className="hidden w-full border-collapse text-sm sm:table">
                      <thead>
                        <tr className="border-y border-border text-left text-muted-foreground">
                          <th className="py-1.5 pr-3 font-medium">Product</th>
                          {showHazardQuantity && <th className="py-1.5 pr-3 font-medium">Quantity</th>}
                          <th className="py-1.5 pr-3 font-medium">Location</th>
                          <th className="w-24 py-1.5 font-medium">UN / HB76</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.hazards.map((h, i) => (
                          <tr key={i} className="border-b border-border">
                            <td className="py-2 pr-3 font-semibold">{h.product}</td>
                            {showHazardQuantity && (
                              <td className="py-2 pr-3">{isBlankValue(h.quantity) ? "-" : h.quantity}</td>
                            )}
                            <td className="py-2 pr-3">{toDisplayCase(h.location) || "-"}</td>
                            <td className="py-2 font-mono">{isBlankValue(h.hb76) ? "-" : h.hb76}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
                {plan.hazardsNote && (
                  <p className="pt-2 text-sm text-muted-foreground">{plan.hazardsNote}</p>
                )}
              </SummarySection>

              {(applianceRows.length > 0 || waterAndIsolationRows.length > 0) && (
                <div className="grid gap-6 md:grid-cols-2">
                  {applianceRows.length > 0 && (
                    <SummarySection title="Appliances on scene">
                      <KeyValueRows rows={applianceRows} />
                    </SummarySection>
                  )}
                  {waterAndIsolationRows.length > 0 && (
                    <SummarySection title="Water and isolation">
                      <KeyValueRows rows={waterAndIsolationRows} />
                    </SummarySection>
                  )}
                </div>
              )}

              {escalationRows.length > 0 && (
                <SummarySection title="Escalation">
                  <KeyValueRows rows={escalationRows} />
                </SummarySection>
              )}

              {/* Phones: contacts and occupancy before the photos */}
              <div className="space-y-4 lg:hidden">
                {contactsPanel}
                {occupancyPanel}
              </div>

              {(plan.showFirePanelSection || plan.streetViewPhotos.length > 0 || plan.streetViewCaption) && (
                <div className="grid gap-6 md:grid-cols-2">
                  {plan.showFirePanelSection && (
                    <PhotoSection
                      title="Fire panel"
                      caption={plan.firePanelCaption}
                      photos={plan.firePanelPhotos}
                      fallbackAlt="Fire panel"
                      onOpen={setLightboxPhoto}
                    />
                  )}
                  {(plan.streetViewPhotos.length > 0 || plan.streetViewCaption) && (
                    <PhotoSection
                      title="Street view"
                      caption={plan.streetViewCaption}
                      photos={plan.streetViewPhotos}
                      fallbackAlt="Street view"
                      onOpen={setLightboxPhoto}
                    />
                  )}
                </div>
              )}

              <div className="lg:hidden">{siteDetailsPanel}</div>
            </div>

            {/* Desktop: quick-reference column */}
            {/* Sticky only on tall windows: the panels are ~1000px, and a sticky column taller than the window hides its bottom. */}
            <aside className="hidden space-y-4 lg:top-[calc(var(--app-header-height,4rem)+1rem)] lg:block lg:[@media(min-height:1100px)]:sticky">
              {accessPanel}
              {contactsPanel}
              {occupancyPanel}
              {siteDetailsPanel}
            </aside>
          </div>
        )}

        {activeTab === "map" && (
          <Suspense
            fallback={
              <Card className="flex h-80 items-center justify-center">
                <Spinner className="size-8 text-muted-foreground" />
              </Card>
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
            <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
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
            </Card>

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
                          {formatDateTime(entry.createdAt)}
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
