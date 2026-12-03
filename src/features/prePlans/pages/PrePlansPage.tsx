import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  FileText,
  KeyRound,
  Map as MapIcon,
  MapPinned,
  Pencil,
  Plus,
  Printer,
  Search,
} from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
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

export function PrePlansPage() {
  const navigate = useNavigate();
  const moduleAccess = useQuery(api.modules.getAllModuleAccess);
  const canEdit = moduleAccess?.prePlansAdmin === true;

  const [nowMs] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [brigadeFilter, setBrigadeFilter] = useState<string>("all");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");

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
    let active = 0;
    let overdue = 0;
    let dueSoon = 0;
    let draft = 0;
    for (const plan of list) {
      if (plan.status === "active") active++;
      if (plan.status === "draft") draft++;
      if (plan.status !== "archived") {
        const rev = getReviewState(plan.reviewDate, nowMs);
        if (rev.kind === "overdue") overdue++;
        else if (rev.kind === "due_soon") dueSoon++;
      }
    }
    return { total: list.length, active, overdue, dueSoon, draft };
  }, [allPlans, nowMs]);

  const filteredPlans = useMemo(() => {
    const list = allPlans ?? [];
    const q = search.trim().toLowerCase();

    return list.filter((plan: PrePlanSummary) => {
      if (statusFilter !== "all") {
        if (plan.status !== statusFilter) return false;
      } else if (plan.status === "archived") {
        // Default "All active/working" hides archived unless explicitly picked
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
  }, [allPlans, brigadeFilter, nowMs, reviewFilter, search, statusFilter]);

  return (
    <div className="space-y-4" data-component="PrePlansPage">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Pre-Plans</h1>
          {allPlans !== undefined && (
            <Badge variant="secondary">
              {filteredPlans.length} {filteredPlans.length === 1 ? "plan" : "plans"}
            </Badge>
          )}
        </div>
        {canEdit && (
          <Button asChild className="gap-1.5">
            <Link to="/pre-plans/new">
              <Plus className="h-4 w-4" />
              New Pre-Plan
            </Link>
          </Button>
        )}
      </div>

      {/* Summary Quick Filter Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("active");
            setReviewFilter("all");
          }}
          className={`text-left rounded-lg border p-3 transition-colors ${
            statusFilter === "active" && reviewFilter === "all"
              ? "border-primary bg-primary/5"
              : "bg-card hover:bg-accent/30"
          }`}
        >
          <div className="text-xs text-muted-foreground">Active Pre-Plans</div>
          <div className="text-2xl font-bold mt-0.5">{counts.active}</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            setReviewFilter(reviewFilter === "overdue" ? "all" : "overdue");
          }}
          className={`text-left rounded-lg border p-3 transition-colors ${
            reviewFilter === "overdue"
              ? "border-red-500 bg-red-50 dark:bg-red-950/30"
              : "bg-card hover:bg-accent/30"
          }`}
        >
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
            Overdue Review
          </div>
          <div className="text-2xl font-bold mt-0.5 text-red-600 dark:text-red-400">
            {counts.overdue}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            setReviewFilter(reviewFilter === "due_soon" ? "all" : "due_soon");
          }}
          className={`text-left rounded-lg border p-3 transition-colors ${
            reviewFilter === "due_soon"
              ? "border-amber-500 bg-amber-50 dark:bg-amber-950/30"
              : "bg-card hover:bg-accent/30"
          }`}
        >
          <div className="text-xs text-muted-foreground">Due Within 30 Days</div>
          <div className="text-2xl font-bold mt-0.5 text-amber-600 dark:text-amber-400">
            {counts.dueSoon}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === "draft" ? "all" : "draft");
            setReviewFilter("all");
          }}
          className={`text-left rounded-lg border p-3 transition-colors ${
            statusFilter === "draft"
              ? "border-primary bg-primary/5"
              : "bg-card hover:bg-accent/30"
          }`}
        >
          <div className="text-xs text-muted-foreground">Drafts</div>
          <div className="text-2xl font-bold mt-0.5">{counts.draft}</div>
        </button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search premises, address, Map Ref (e.g. 204 E6), alarm #, ASE #..."
              className="pl-8 h-9"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as StatusFilter)}
          >
            <SelectTrigger className="w-full sm:w-40 h-9">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All (excl. Archived)</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="needs_review">Needs Review</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>

          {brigades.length > 1 && (
            <Select value={brigadeFilter} onValueChange={setBrigadeFilter}>
              <SelectTrigger className="w-full sm:w-44 h-9">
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
          )}

          <Select
            value={reviewFilter}
            onValueChange={(v) => setReviewFilter(v as ReviewFilter)}
          >
            <SelectTrigger className="w-full sm:w-44 h-9">
              <SelectValue placeholder="Review status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any Review Date</SelectItem>
              <SelectItem value="overdue">Overdue Only</SelectItem>
              <SelectItem value="due_soon">Due Within 30d</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Loading / Empty / List */}
      {allPlans === undefined ? (
        <div className="flex justify-center py-12">
          <Spinner className="size-8 text-muted-foreground" />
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
              <Button asChild className="gap-1.5">
                <Link to="/pre-plans/new">
                  <Plus className="h-4 w-4" />
                  Create Pre-Plan
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Mobile / Tablet Card List */}
          <div className="grid grid-cols-1 gap-2.5 md:hidden">
            {filteredPlans.map((plan) => {
              const review = getReviewState(plan.reviewDate, nowMs);
              const statusMeta = PRE_PLAN_STATUS_META[plan.status];
              return (
                <Card
                  key={plan._id}
                  className="cursor-pointer hover:border-primary/40 transition-colors"
                  onClick={() => navigate(`/pre-plans/${plan._id}`)}
                >
                  <CardContent className="p-3.5 space-y-2">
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
                        <Badge variant="outline" className="font-mono shrink-0">
                          {plan.mapRef}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      <Badge tone={review.tone}>{review.label}</Badge>
                      <Badge
                        className={
                          plan.hasKeys
                            ? "bg-red-600 text-white border-transparent"
                            : "bg-muted text-muted-foreground border-transparent"
                        }
                      >
                        <KeyRound className="h-3 w-3 mr-1" />
                        Keys: {plan.hasKeys ? "Y" : "N"}
                      </Badge>
                      {plan.alarmNumber && (
                        <Badge variant="outline" className="text-red-700 dark:text-red-400">
                          {plan.alarmNumber}
                        </Badge>
                      )}
                      {plan.hasMap && (
                        <Badge variant="secondary" className="gap-1">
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

          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Premises</TableHead>
                  <TableHead className="w-24">Map Ref</TableHead>
                  <TableHead className="w-28">Alarm / Keys</TableHead>
                  <TableHead className="w-36">Type</TableHead>
                  <TableHead className="w-28">Pack</TableHead>
                  <TableHead className="w-36">Review</TableHead>
                  <TableHead className="w-28 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPlans.map((plan) => {
                  const review = getReviewState(plan.reviewDate, nowMs);
                  const statusMeta = PRE_PLAN_STATUS_META[plan.status];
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
                            <Badge tone={statusMeta.tone} className="text-[10px]">
                              {statusMeta.label}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">{plan.address}</div>
                      </TableCell>
                      <TableCell>
                        {plan.mapRef ? (
                          <Badge variant="outline" className="font-mono">
                            {plan.mapRef}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                            {plan.alarmNumber || "N/A"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <span
                              className={`inline-flex items-center justify-center rounded px-1.5 font-bold text-white ${
                                plan.hasKeys ? "bg-red-600" : "bg-neutral-500"
                              }`}
                            >
                              {plan.hasKeys ? "Y" : "N"}
                            </span>
                            {plan.linkedKeyPeg || plan.keyPegLabel || ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {plan.businessType || "-"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          {plan.hasMap && (
                            <span
                              className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400"
                              title="Interactive tactical map enabled"
                            >
                              <MapIcon className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <span className="inline-flex items-center gap-0.5">
                            <FileText className="h-3.5 w-3.5" />
                            {1 + (plan.hasMap ? 1 : 0) + plan.pageCount}p
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge tone={review.tone}>{review.label}</Badge>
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
          </Card>
        </>
      )}
    </div>
  );
}
