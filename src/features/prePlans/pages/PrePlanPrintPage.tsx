import { useState } from "react";
import { useQuery } from "convex/react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toastError } from "@/lib/errors";
import { PrePlanPrintSheet } from "../components/PrePlanPrintSheet";
import { ScaledA3Preview } from "../components/ScaledA3Preview";

type PaperSize = "a3" | "a4";

export function PrePlanPrintPage() {
  const { prePlanId } = useParams<{ prePlanId: string }>();
  const plan = useQuery(
    api.prePlans.get,
    prePlanId ? { id: prePlanId as Id<"prePlans"> } : "skip",
  );

  const [paperSize, setPaperSize] = useState<PaperSize>("a3");
  const [includeMapPage, setIncludeMapPage] = useState(true);
  const [includeSupplementaryPages, setIncludeSupplementaryPages] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleDownloadPdf = async () => {
    if (!plan) return;
    setExportingPdf(true);
    try {
      const { exportPrePlanToPdf } = await import("../utils/exportPrePlanToPdf");
      await exportPrePlanToPdf(plan, {
        includeMapPage,
        includeSupplementaryPages,
      });
      toast.success("Downloaded A3 PDF");
    } catch (err) {
      toastError(err, "Failed to generate A3 PDF");
    } finally {
      setExportingPdf(false);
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

  return (
    <div className="space-y-4">
      {paperSize === "a4" && (
        <style>{`@media print { @page { size: A4 landscape; margin: 5mm; } }`}</style>
      )}

      {/* Non-printing Toolbar */}
      <Card className="print:hidden flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to={`/pre-plans/${plan._id}`}>
              <ArrowLeft className="h-4 w-4" />
              Back to Pre-Plan
            </Link>
          </Button>
          <span className="text-sm font-semibold truncate hidden sm:inline">
            {plan.premisesName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Label htmlFor="print-paper" className="text-xs">
              Paper
            </Label>
            <Select
              value={paperSize}
              onValueChange={(v) => setPaperSize(v as PaperSize)}
            >
              <SelectTrigger id="print-paper" className="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a3">A3 Landscape (Truck)</SelectItem>
                <SelectItem value="a4">A4 Landscape (Fit)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {plan.map?.enabled && plan.map?.includeInPrint && (
            <div className="flex items-center gap-1.5">
              <Switch
                id="print-include-map"
                checked={includeMapPage}
                onCheckedChange={setIncludeMapPage}
              />
              <Label htmlFor="print-include-map" className="text-xs">
                Map Page
              </Label>
            </div>
          )}

          {plan.pages.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Switch
                id="print-include-supp"
                checked={includeSupplementaryPages}
                onCheckedChange={setIncludeSupplementaryPages}
              />
              <Label htmlFor="print-include-supp" className="text-xs">
                Extra Sheets ({plan.pages.length})
              </Label>
            </div>
          )}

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
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              Print Now
            </Button>
          </div>
        </div>
      </Card>

      {/* Screen Scaled Preview */}
      <div className="print:hidden">
        <ScaledA3Preview
          plan={plan}
          includeMapPage={includeMapPage}
          includeSupplementaryPages={includeSupplementaryPages}
        />
      </div>

      {/* Exact Native Physical Print Output */}
      <div className="hidden print:block">
        <PrePlanPrintSheet
          plan={plan}
          includeMapPage={includeMapPage}
          includeSupplementaryPages={includeSupplementaryPages}
        />
      </div>
    </div>
  );
}
