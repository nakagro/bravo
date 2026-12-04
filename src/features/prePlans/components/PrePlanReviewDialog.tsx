import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CalendarCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { DatePicker } from "@/components/shared/DatePicker";
import { MemberCombobox } from "@/components/shared/MemberCombobox";
import { ResponsiveModal } from "@/components/shared/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toastError } from "@/lib/errors";
import { fromDateInputValue, toDateInputValue } from "../constants";

interface PrePlanReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prePlanId: Id<"prePlans">;
  premisesName: string;
  initialCheckedByName?: string;
  initialCheckedByUserId?: Id<"users">;
  initialCirculated?: boolean;
}

export function PrePlanReviewDialog({
  open,
  onOpenChange,
  prePlanId,
  premisesName,
  initialCheckedByName,
  initialCheckedByUserId,
  initialCirculated,
}: PrePlanReviewDialogProps) {
  const reviewers = useQuery(api.prePlans.listReviewers);
  const markReviewed = useMutation(api.prePlans.markReviewed);

  const todayIso = toDateInputValue(Date.now());
  const nextYearDate = new Date();
  nextYearDate.setFullYear(nextYearDate.getFullYear() + 1);
  const nextYearIso = toDateInputValue(nextYearDate.getTime());

  const [dateCheckedStr, setDateCheckedStr] = useState(todayIso);
  const [reviewDateStr, setReviewDateStr] = useState(nextYearIso);
  const [checkedByUserId, setCheckedByUserId] = useState<Id<"users"> | null>(
    initialCheckedByUserId ?? null,
  );
  const [externalReviewerName, setExternalReviewerName] = useState(
    initialCheckedByUserId ? "" : initialCheckedByName ?? "",
  );
  const [checkedByName, setCheckedByName] = useState(initialCheckedByName ?? "");
  const [circulated, setCirculated] = useState(initialCirculated ?? true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = Date.now();
    const yearAhead = new Date(now);
    yearAhead.setFullYear(yearAhead.getFullYear() + 1);
    setDateCheckedStr(toDateInputValue(now));
    setReviewDateStr(toDateInputValue(yearAhead.getTime()));
    setCheckedByUserId(initialCheckedByUserId ?? null);
    setExternalReviewerName(initialCheckedByUserId ? "" : initialCheckedByName ?? "");
    setCheckedByName(initialCheckedByName ?? "");
    setCirculated(initialCirculated ?? true);
  }, [open, initialCheckedByName, initialCheckedByUserId, initialCirculated]);

  const memberOptions = (reviewers ?? []).map((member) => ({
    _id: member._id,
    name: member.displayName,
    rank: member.rank,
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dateChecked = fromDateInputValue(dateCheckedStr);
    const reviewDate = fromDateInputValue(reviewDateStr);
    if (!dateChecked || !reviewDate) {
      toast.error("Please select valid checked and review dates");
      return;
    }
    if (!checkedByName.trim()) {
      toast.error("Please enter who checked this pre-plan");
      return;
    }

    setSaving(true);
    try {
      await markReviewed({
        id: prePlanId,
        dateChecked,
        checkedByName: checkedByName.trim(),
        checkedByUserId: checkedByUserId ?? undefined,
        reviewDate,
        circulated,
      });
      toast.success("Pre-plan review stamp updated");
      onOpenChange(false);
    } catch (err) {
      toastError(err, "Failed to update review stamp");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={() => onOpenChange(false)}
      title="Mark Pre-Plan Reviewed"
      maxWidth="sm:max-w-md"
    >
      <p className="text-xs text-muted-foreground mb-3">
        Update the annual review stamp for {premisesName}
      </p>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <MemberCombobox
          label="Checked By (Member)"
          options={memberOptions}
          value={checkedByUserId}
          onChange={(nextUserId) => {
            setCheckedByUserId(nextUserId);
            if (nextUserId) {
              setExternalReviewerName("");
              const match = reviewers?.find((r) => r._id === nextUserId);
              if (match) {
                setCheckedByName(match.displayName.toUpperCase());
              }
            } else if (!externalReviewerName) {
              setCheckedByName("");
            }
          }}
          externalName={externalReviewerName}
          onExternalChange={(name) => {
            setExternalReviewerName(name);
            if (name.trim()) {
              setCheckedByName(name.trim().toUpperCase());
            } else if (!checkedByUserId) {
              setCheckedByName("");
            }
          }}
          placeholder="Search member or type a name..."
          showClearButton
        />

        <div className="space-y-1.5">
          <Label htmlFor="review-name">Printed Name on Stamp</Label>
          <Input
            id="review-name"
            className="min-h-11"
            value={checkedByName}
            onChange={(e) => setCheckedByName(e.target.value)}
            placeholder="e.g. J. ELLIS"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-3">
          <div className="space-y-1.5">
            <Label>Date Checked</Label>
            <DatePicker
              value={dateCheckedStr}
              onChange={setDateCheckedStr}
              placeholder="Select date checked"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Next Review Date</Label>
            <DatePicker
              value={reviewDateStr}
              onChange={setReviewDateStr}
              placeholder="Select review date"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <div>
            <Label htmlFor="review-circulated" className="text-sm font-medium">
              Circulated to Appliances / Tablet
            </Label>
            <p className="text-xs text-muted-foreground">
              Confirm updated folders and truck tablet copies are current
            </p>
          </div>
          <Switch
            id="review-circulated"
            checked={circulated}
            onCheckedChange={setCirculated}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="min-h-11 w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="min-h-11 w-full sm:w-auto gap-1.5"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CalendarCheck className="h-4 w-4" />
            )}
            Save Review Stamp
          </Button>
        </div>
      </form>
    </ResponsiveModal>
  );
}
