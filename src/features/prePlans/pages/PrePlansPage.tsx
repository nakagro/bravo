import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileText,
  Filter as FilterIcon,
  KeyRound,
  Map as MapIcon,
  MapPinned,
  Pencil,
  Plus,
  Printer,
  X,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { EmptyState } from "@/components/shared/EmptyState";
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
import {
  getReviewState,
  PRE_PLAN_STATUS_META,
} from "../constants";
import type { PrePlanStatus, PrePlanSummary } from "../types";

type StatusFilter = "all" | PrePlanStatus;
type ReviewFilter = "all" | "overdue" | "due_soon";
type SortField = "premisesName" | "mapRef" | "reviewDate";
type SortDirection = "asc" | "desc";

const VIEW_MODE_KEY = "prePlans-viewMode";

function hasRealAlarm(alarmNumber?: string): boolean {
  const trimmed = alarmNumber?.trim();
  return Boolean(trimmed && trimmed.toUpperCase() !== "N/A");
}

export function PrePlansPage() {
  const navigate = useNavigate();
  const moduleAccess = useQuery(api.modules.getAllModuleAccess);
  const canEdit = moduleAccess?.prePlansAdmin === true;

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
      } else if (sortConfig.field === "mapRef") {
        cmp = (a.mapRef ?? "").localeCompare(b.mapRef ?? "");
      } else if (sortConfig.field === "reviewDate") {
        const av = a.reviewDate ?? Number.MAX_SAFE_INTEGER;
        const bv = b.reviewDate ?? Number.MAX_SAFE_INTEGER;
        cmp = av - bv;
      }
      return sortConfig.direction === "asc" ? cmp : -cmp;
    });
  }, [allPlans, brigadeFilter, nowMs, reviewFilter, search, sortConfig, statusFilter]);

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

      {/* Search & Filter Toolbar */}
      <div className="space-y-2.5">
        <div className="flex gap-2">
          <InventorySearch
            value={search}
            onChange={setSearch}
            placeholder="Search premises, address, Map Ref, alarm #..."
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

        {/* Slim review-attention quick filter strip (only when items need attention) */}
        {(counts.overdue > 0 || counts.dueSoon > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {counts.overdue > 0 && (
              <button
                type="button"
                onClick={() =>
                  setReviewFilter(reviewFilter === "overdue" ? "all" : "overdue")
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  reviewFilter === "overdue"
                    ? "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                {counts.overdue} overdue review
              </button>
            )}
            {counts.dueSoon > 0 && (
              <button
                type="button"
                onClick={() =>
                  setReviewFilter(reviewFilter === "due_soon" ? "all" : "due_soon")
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-colors ${
                  reviewFilter === "due_soon"
                    ? "border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {counts.dueSoon} due within 30d
              </button>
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
          {filteredPlans.map((plan) => {
            const review = getReviewState(plan.reviewDate, nowMs);
            const statusMeta = PRE_PLAN_STATUS_META[plan.status];
            const peg = plan.linkedKeyPeg || plan.keyPegLabel;
            const showAlarm = hasRealAlarm(plan.alarmNumber);
            return (
              <Card
                key={plan._id}
                className="cursor-pointer hover:border-primary/40 transition-colors"
                onClick={() => navigate(`/pre-plans/${plan._id}`)}
              >
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm leading-snug">
                        {plan.premisesName}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {plan.address}
                      </div>
                    </div>
                    {plan.mapRef && (
                      <Badge variant="outline" className="font-mono shrink-0 whitespace-nowrap">
                        {plan.mapRef}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {plan.status !== "active" && (
                      <Badge tone={statusMeta.tone} className="whitespace-nowrap">
                        {statusMeta.label}
                      </Badge>
                    )}
                    <Badge tone={review.tone} className="whitespace-nowrap">
                      {review.label}
                    </Badge>
                    {plan.hasKeys && (
                      <Badge className="bg-red-600 text-white border-transparent whitespace-nowrap">
                        <KeyRound className="h-3 w-3 mr-1" />
                        Keys{peg ? ` · ${peg}` : ""}
                      </Badge>
                    )}
                    {showAlarm && (
                      <Badge
                        variant="outline"
                        className="text-red-700 dark:text-red-400 whitespace-nowrap"
                      >
                        {plan.alarmNumber}
                      </Badge>
                    )}
                    {plan.hasMap && (
                      <Badge variant="secondary" className="gap-1 whitespace-nowrap">
                        <MapIcon className="h-3 w-3" />
                        Map
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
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
                  <SortableTableHeader
                    field="mapRef"
                    label="Map Ref"
                    currentField={sortConfig.field}
                    direction={sortConfig.direction}
                    onSort={handleSort}
                    className="w-28"
                  />
                  <TableHead className="w-32">Alarm / Keys</TableHead>
                  <TableHead className="w-40">Type</TableHead>
                  <TableHead className="w-24">Pack</TableHead>
                  <SortableTableHeader
                    field="reviewDate"
                    label="Review"
                    currentField={sortConfig.field}
                    direction={sortConfig.direction}
                    onSort={handleSort}
                    className="w-36"
                  />
                  <TableHead className="w-24 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlans.map((plan) => {
                  const review = getReviewState(plan.reviewDate, nowMs);
                  const statusMeta = PRE_PLAN_STATUS_META[plan.status];
                  const peg = plan.linkedKeyPeg || plan.keyPegLabel || "";
                  const alarmPresent = hasRealAlarm(plan.alarmNumber);
                  return (
                    <TableRow
                      key={plan._id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/pre-plans/${plan._id}`)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{plan.premisesName}</span>
                          {plan.status !== "active" && (
                            <Badge tone={statusMeta.tone} className="text-[10px] whitespace-nowrap">
                              {statusMeta.label}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">{plan.address}</div>
                      </TableCell>
                      <TableCell>
                        {plan.mapRef ? (
                          <Badge variant="outline" className="font-mono whitespace-nowrap">
                            {plan.mapRef}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span
                            className={
                              alarmPresent
                                ? "text-xs font-semibold text-red-700 dark:text-red-400"
                                : "text-xs text-muted-foreground"
                            }
                          >
                            {plan.alarmNumber || "N/A"}
                          </span>
                          {plan.hasKeys ? (
                            <span className="inline-flex items-center gap-1 text-[11px]">
                              <span className="inline-flex items-center justify-center rounded bg-red-600 px-1.5 font-bold text-white">
                                Y
                              </span>
                              {peg}
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">No keys</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {plan.businessType || "-"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground whitespace-nowrap">
                          {plan.hasMap && (
                            <span
                              className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400"
                              title="Interactive tactical map enabled"
                            >
                              <MapIcon className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <FileText className="h-3.5 w-3.5" />
                            {1 + (plan.hasMap ? 1 : 0) + plan.pageCount}p
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge tone={review.tone} className="whitespace-nowrap">
                          {review.label}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            asChild
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            title="Print A3"
                          >
                            <Link to={`/pre-plans/${plan._id}/print`}>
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
                              <Link to={`/pre-plans/${plan._id}/edit`}>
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
          </div>
        </Card>
      )}
    </div>
  );
}
