import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { CalendarCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ResponsiveModal } from "@/components/shared/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

const CUSTOM_REVIEWER = "__custom__";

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
  const [checkedByUserId, setCheckedByUserId] = useState<string>(
    initialCheckedByUserId ?? CUSTOM_REVIEWER,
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
    setCheckedByUserId(initialCheckedByUserId ?? CUSTOM_REVIEWER);
    setCheckedByName(initialCheckedByName ?? "");
    setCirculated(initialCirculated ?? true);
  }, [open, initialCheckedByName, initialCheckedByUserId, initialCirculated]);

  const handleMemberSelect = (val: string) => {
    setCheckedByUserId(val);
    if (val !== CUSTOM_REVIEWER && reviewers) {
      const match = reviewers.find((r) => r._id === val);
      if (match) {
        setCheckedByName(match.displayName.toUpperCase());
      }
    }
  };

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
        checkedByUserId:
          checkedByUserId !== CUSTOM_REVIEWER
            ? (checkedByUserId as Id<"users">)
            : undefined,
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
        <div className="space-y-1.5">
          <Label htmlFor="review-member">Checked By (Member)</Label>
          <Select value={checkedByUserId} onValueChange={handleMemberSelect}>
            <SelectTrigger id="review-member">
              <SelectValue placeholder="Select member or enter name" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={CUSTOM_REVIEWER}>Custom name...</SelectItem>
              {(reviewers ?? []).map((member) => (
                <SelectItem key={member._id} value={member._id}>
                  {member.displayName}
                  {member.rank ? ` (${member.rank})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="review-name">Printed Name on Stamp</Label>
          <Input
            id="review-name"
            value={checkedByName}
            onChange={(e) => setCheckedByName(e.target.value)}
            placeholder="e.g. J. ELLIS"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="review-checked-date">Date Checked</Label>
            <Input
              id="review-checked-date"
              type="date"
              value={dateCheckedStr}
              onChange={(e) => setDateCheckedStr(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="review-due-date">Next Review Date</Label>
            <Input
              id="review-due-date"
              type="date"
              value={reviewDateStr}
              onChange={(e) => setReviewDateStr(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-md border p-3">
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

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className="gap-1.5">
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
