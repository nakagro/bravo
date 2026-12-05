import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronUp,
  Filter as FilterIcon,
  KeyRound,
  MapPinned,
  Pencil,
  Plus,
  Printer,
  X,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageTabs } from "@/components/shared/PageTabs";
import { InventorySearch } from "@/components/shared/InventorySearch";
import { SortableTableHeader } from "@/components/shared/SortableTableHeader";
import {
  getSavedViewMode,
  ViewModeToggle,
  type ViewMode,
} from "@/components/shared/ViewModeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMonthYear } from "@/lib/dateFormat";
import {
  statusToneClasses,
  statusToneDotClasses,
  statusToneTextClasses,
  type StatusTone,
} from "@/lib/statusTone";
import { cn } from "@/lib/utils";
import { NeighbouringBrigadesTab } from "../components/NeighbouringBrigadesTab";
import { getReviewState, PRE_PLAN_STATUS_META } from "../constants";
import type { PrePlanStatus, PrePlanSummary } from "../types";
import { getReviewNotice, toDisplayCase, type ReviewNotice } from "../utils/display";

type StatusFilter = "all" | PrePlanStatus;
type ReviewFilter = "all" | "overdue" | "due_soon";
type SortField = "premisesName" | "reviewDate";
type SortDirection = "asc" | "desc";

const VIEW_MODE_KEY = "prePlans-viewMode";

const PRE_PLAN_TABS = [
  { key: "ours", label: "Our plans" },
  { key: "neighbours", label: "Neighbouring brigades" },
];

export function PrePlansPage() {
  const navigate = useNavigate();
  const moduleAccess = useQuery(api.modules.getAllModuleAccess);
  const canEdit = moduleAccess?.prePlansAdmin === true;
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "neighbours" ? "neighbours" : "ours";
  const handleTabChange = (tab: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === "ours") next.delete("tab");
        else next.set("tab", tab);
        return next;
      },
      { replace: true },
    );
  };
  const tabs = (
    <PageTabs
      tabs={PRE_PLAN_TABS}
      activeTab={activeTab}
      onChange={handleTabChange}
      ariaLabel="Pre-plan tabs"
    />
  );

  const [nowMs] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [brigadeFilter, setBrigadeFilter] = useState<string>("all");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => getSavedViewMode(VIEW_MODE_KEY));
  const [sortConfig, setSortConfig] = useState<{
    field: SortField;
    direction: SortDirection;
  }>({
    field: "premisesName",
    direction: "asc",
  });

  // Fetch all non-filtered records once to compute counts + unique brigades cleanly,
  // while keeping filtered search responsive in real time.
  const allPlans = useQuery(api.prePlans.list, { nowMs });

  const brigades = useMemo(() => {
    const set = new Set<string>();
    for (const p of allPlans ?? []) {
      if (p.brigadeName?.trim()) set.add(p.brigadeName.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allPlans]);

  const counts = useMemo(() => {
    const list = allPlans ?? [];
    let overdue = 0;
    let dueSoon = 0;
    for (const plan of list) {
      if (plan.status !== "archived") {
        const rev = getReviewState(plan.reviewDate, nowMs);
        if (rev.kind === "overdue") overdue++;
        else if (rev.kind === "due_soon") dueSoon++;
      }
    }
    return { total: list.length, overdue, dueSoon };
  }, [allPlans, nowMs]);

  const handleSort = (field: SortField) => {
    setSortConfig((prev) =>
      prev.field === field
        ? { field, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { field, direction: "asc" },
    );
  };

  const activeSelectFilterCount = [
    statusFilter !== "all",
    brigadeFilter !== "all",
    reviewFilter !== "all",
  ].filter(Boolean).length;

  const hasActiveFilters = search.trim() !== "" || activeSelectFilterCount > 0;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setBrigadeFilter("all");
    setReviewFilter("all");
  };

  const filteredPlans = useMemo(() => {
    const list = allPlans ?? [];
    const q = search.trim().toLowerCase();

    const filtered = list.filter((plan: PrePlanSummary) => {
      if (statusFilter !== "all") {
        if (plan.status !== statusFilter) return false;
      } else if (plan.status === "archived") {
        // Default "Active & Drafts" hides archived unless explicitly picked
        return false;
      }

      if (brigadeFilter !== "all" && (plan.brigadeName ?? "") !== brigadeFilter) {
        return false;
      }

      if (reviewFilter !== "all") {
        const rev = getReviewState(plan.reviewDate, nowMs);
        if (reviewFilter === "overdue" && rev.kind !== "overdue") return false;
        if (reviewFilter === "due_soon" && rev.kind !== "due_soon") return false;
      }

      if (q) {
        const hay = [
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
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      let cmp = 0;
      if (sortConfig.field === "premisesName") {
        cmp = a.premisesName.localeCompare(b.premisesName);
      } else if (sortConfig.field === "reviewDate") {
        const av = a.reviewDate ?? Number.MAX_SAFE_INTEGER;
        const bv = b.reviewDate ?? Number.MAX_SAFE_INTEGER;
        cmp = av - bv;
      }
      return sortConfig.direction === "asc" ? cmp : -cmp;
    });
  }, [allPlans, brigadeFilter, nowMs, reviewFilter, search, sortConfig, statusFilter]);

  if (activeTab === "neighbours") {
    return (
      <div className="space-y-4" data-component="PrePlansPage">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Pre-Plans</h1>
        {tabs}
        <NeighbouringBrigadesTab canEdit={canEdit} />
      </div>
    );
  }

  return (
    <div className="space-y-4" data-component="PrePlansPage">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white whitespace-nowrap">
            Pre-Plans
          </h1>
          {allPlans !== undefined && (
            <Badge variant="secondary" className="shrink-0 whitespace-nowrap tabular-nums">
              {filteredPlans.length}
              <span className="hidden sm:inline sm:ml-1">
                {filteredPlans.length === 1 ? "plan" : "plans"}
              </span>
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ViewModeToggle storageKey={VIEW_MODE_KEY} value={viewMode} onChange={setViewMode} />
          {canEdit && (
            <Button asChild size="sm" className="min-h-11 gap-1.5 px-3">
              <Link to="/pre-plans/new">
                <Plus className="h-4 w-4" />
                <span className="sm:hidden">New</span>
                <span className="hidden sm:inline">New Pre-Plan</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {tabs}

      {/* Search & Filter Toolbar */}
      <div className="space-y-2.5">
        <div className="flex gap-2">
          <InventorySearch
            value={search}
            onChange={setSearch}
            placeholder="Search pre-plans"
            debounceMs={150}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className="min-h-11 shrink-0 gap-1.5 px-3"
          >
            <FilterIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeSelectFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                {activeSelectFilterCount}
              </span>
            )}
            {showFilters ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={clearFilters}
              className="min-h-11 shrink-0 px-3"
              title="Clear filters"
              aria-label="Clear filters"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Review quick filters (only when something needs attention) */}
        {(counts.overdue > 0 || counts.dueSoon > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {counts.overdue > 0 && (
              <ReviewFilterPill
                tone="danger"
                active={reviewFilter === "overdue"}
                onClick={() => setReviewFilter(reviewFilter === "overdue" ? "all" : "overdue")}
              >
                {counts.overdue} overdue for review
              </ReviewFilterPill>
            )}
            {counts.dueSoon > 0 && (
              <ReviewFilterPill
                tone="warning"
                active={reviewFilter === "due_soon"}
                onClick={() => setReviewFilter(reviewFilter === "due_soon" ? "all" : "due_soon")}
              >
                {counts.dueSoon} due soon
              </ReviewFilterPill>
            )}
          </div>
        )}

        {/* Collapsible Filter Panel */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="preplan-filter-status" className="text-xs font-medium">
                Status
              </Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as StatusFilter)}
              >
                <SelectTrigger id="preplan-filter-status" className="min-h-11 bg-background">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Active &amp; Drafts</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="needs_review">Needs Review</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="preplan-filter-review" className="text-xs font-medium">
                Review Schedule
              </Label>
              <Select
                value={reviewFilter}
                onValueChange={(v) => setReviewFilter(v as ReviewFilter)}
              >
                <SelectTrigger id="preplan-filter-review" className="min-h-11 bg-background">
                  <SelectValue placeholder="Review status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any Review Date</SelectItem>
                  <SelectItem value="overdue">Overdue Only</SelectItem>
                  <SelectItem value="due_soon">Due Within 30d</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {brigades.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="preplan-filter-brigade" className="text-xs font-medium">
                  Brigade
                </Label>
                <Select value={brigadeFilter} onValueChange={setBrigadeFilter}>
                  <SelectTrigger id="preplan-filter-brigade" className="min-h-11 bg-background">
                    <SelectValue placeholder="Brigade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Brigades</SelectItem>
                    {brigades.map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Loading / Empty / List */}
      {allPlans === undefined ? (
        <div className="space-y-2.5" aria-label="Loading pre-plans">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
        </div>
      ) : filteredPlans.length === 0 ? (
        <EmptyState
          icon={<MapPinned />}
          title={counts.total === 0 ? "No pre-plans yet" : "No matching pre-plans"}
          description={
            counts.total === 0
              ? "Create your brigade's first tactical pre-incident plan with an interactive map and A3 truck folder printout."
              : "Adjust your search or status filters to see other pre-plans."
          }
          action={
            canEdit && counts.total === 0 ? (
              <Button asChild className="min-h-11 gap-1.5">
                <Link to="/pre-plans/new">
                  <Plus className="h-4 w-4" />
                  Create Pre-Plan
                </Link>
              </Button>
            ) : hasActiveFilters ? (
              <Button type="button" variant="outline" className="min-h-11" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPlans.map((plan) => (
            <Card
              key={plan._id}
              className="h-full cursor-pointer hover:border-primary/40 transition-colors"
              onClick={() => navigate(`/pre-plans/${plan._id}`)}
            >
              <CardContent className="flex h-full items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <PlanIdentity plan={plan} />
                  <ReviewLine notice={getReviewNotice(plan.reviewDate, nowMs)} className="mt-2" />
                </div>
                <KeysMark hasKeys={plan.hasKeys} className="mt-0.5" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Phones: compact rows instead of a squeezed table */}
          <Card className="overflow-hidden md:hidden">
            <ul className="divide-y divide-border">
              {filteredPlans.map((plan) => {
                const notice = getReviewNotice(plan.reviewDate, nowMs);
                return (
                  <li key={plan._id}>
                    <Link
                      to={`/pre-plans/${plan._id}`}
                      className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-muted/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{plan.premisesName}</div>
                        <div className="truncate text-sm text-muted-foreground">
                          {toDisplayCase(plan.address)}
                        </div>
                      </div>
                      <KeysMark hasKeys={plan.hasKeys} />
                      {notice && (
                        <span
                          className={`size-2 shrink-0 rounded-full ${statusToneDotClasses[notice.tone]}`}
                          aria-label={notice.short}
                          title={notice.short}
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="hidden overflow-hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHeader
                    field="premisesName"
                    label="Premises"
                    currentField={sortConfig.field}
                    direction={sortConfig.direction}
                    onSort={handleSort}
                  />
                  <TableHead className="w-64">Type</TableHead>
                  <TableHead className="w-16">Keys</TableHead>
                  <SortableTableHeader
                    field="reviewDate"
                    label="Review"
                    currentField={sortConfig.field}
                    direction={sortConfig.direction}
                    onSort={handleSort}
                    className="w-48"
                  />
                  <TableHead className="w-24">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlans.map((plan) => {
                  const notice = getReviewNotice(plan.reviewDate, nowMs);
                  return (
                    <TableRow
                      key={plan._id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/pre-plans/${plan._id}`)}
                    >
                      <TableCell>
                        <PlanIdentity plan={plan} />
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {toDisplayCase(plan.businessType) || "-"}
                      </TableCell>
                      <TableCell>
                        <KeysMark hasKeys={plan.hasKeys} />
                      </TableCell>
                      <TableCell>
                        {notice ? (
                          <ReviewLine notice={notice} />
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {plan.reviewDate ? `Next ${formatMonthYear(plan.reviewDate)}` : "-"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            asChild
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            title="Print A3"
                          >
                            <Link to={`/pre-plans/${plan._id}/print`} aria-label="Print A3">
                              <Printer className="h-4 w-4" />
                            </Link>
                          </Button>
                          {canEdit && (
                            <Button
                              asChild
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              title="Edit pre-plan"
                            >
                              <Link to={`/pre-plans/${plan._id}/edit`} aria-label="Edit pre-plan">
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}

/** Name and address, plus a status badge only when the plan isn't active. */
function PlanIdentity({ plan }: { plan: PrePlanSummary }) {
  const statusMeta = PRE_PLAN_STATUS_META[plan.status];
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold leading-snug">{plan.premisesName}</span>
        {plan.status !== "active" && (
          <Badge tone={statusMeta.tone} className="whitespace-nowrap">
            {statusMeta.label}
          </Badge>
        )}
      </div>
      <div className="mt-0.5 text-sm text-muted-foreground">{toDisplayCase(plan.address)}</div>
    </div>
  );
}

/** "Review overdue" / "Review due in 12 days" with a tone dot. Renders nothing when in date. */
function ReviewLine({ notice, className }: { notice: ReviewNotice | null; className?: string }) {
  if (!notice) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 text-sm font-medium",
        statusToneTextClasses[notice.tone],
        className,
      )}
    >
      <span className={cn("size-2 shrink-0 rounded-full", statusToneDotClasses[notice.tone])} />
      {notice.short}
    </div>
  );
}

/** A quiet key icon when the brigade holds keys for the premises. */
function KeysMark({ hasKeys, className }: { hasKeys: boolean; className?: string }) {
  if (!hasKeys) return null;
  return (
    <KeyRound
      className={cn("size-4 shrink-0 text-muted-foreground/70", className)}
      aria-label="Keys held"
      role="img"
    />
  );
}

function ReviewFilterPill({
  tone,
  active,
  onClick,
  children,
}: {
  tone: StatusTone;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 font-medium transition-colors",
        active
          ? statusToneClasses[tone]
          : "border-border bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      <span className={cn("size-2 rounded-full", statusToneDotClasses[tone])} />
      {children}
    </button>
  );
}
