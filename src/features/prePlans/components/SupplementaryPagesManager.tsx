import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  ArrowDown,
  ArrowUp,
  EllipsisVertical,
  FlaskConical,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ResponsiveModal } from "@/components/shared/ResponsiveModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toastError } from "@/lib/errors";
import { compressImage, validateImageFile } from "@/lib/imageCompression";
import { PAGE_LAYOUT_LABELS } from "../constants";
import type {
  PrePlanChemicalRow,
  PrePlanPageData,
  PrePlanPageItemWithUrl,
  PrePlanPageLayout,
} from "../types";

interface SupplementaryPagesManagerProps {
  prePlanId: Id<"prePlans">;
  pages: PrePlanPageData[];
  canEdit: boolean;
}

interface DraftPageItem {
  id: string;
  storageId: Id<"_storage">;
  caption: string;
  previewUrl: string | null;
}

export function SupplementaryPagesManager({
  prePlanId,
  pages,
  canEdit,
}: SupplementaryPagesManagerProps) {
  const generateUploadUrl = useMutation(api.prePlans.generateUploadUrl);
  const addPage = useMutation(api.prePlans.addPage);
  const updatePage = useMutation(api.prePlans.updatePage);
  const deletePage = useMutation(api.prePlans.deletePage);
  const reorderPages = useMutation(api.prePlans.reorderPages);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPageId, setEditingPageId] = useState<Id<"prePlanPages"> | null>(null);
  const [title, setTitle] = useState("");
  const [layout, setLayout] = useState<PrePlanPageLayout>("single");
  const [items, setItems] = useState<DraftPageItem[]>([]);
  const [chemicals, setChemicals] = useState<PrePlanChemicalRow[]>([]);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingPage, setDeletingPage] = useState<PrePlanPageData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCreateModal = () => {
    setEditingPageId(null);
    setTitle("");
    setLayout("single");
    setItems([]);
    setChemicals([]);
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (page: PrePlanPageData) => {
    setEditingPageId(page._id);
    setTitle(page.title);
    setLayout(page.layout);
    setItems(
      page.items.map((item: PrePlanPageItemWithUrl) => ({
        id: item.id,
        storageId: item.storageId,
        caption: item.caption ?? "",
        previewUrl: item.url,
      })),
    );
    setChemicals(page.chemicals ?? []);
    setNotes(page.notes ?? "");
    setModalOpen(true);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const remaining = 8 - items.length;
    if (remaining <= 0) {
      toast.error("Maximum of 8 images per supplementary page");
      return;
    }

    setUploading(true);
    try {
      const uploaded: DraftPageItem[] = [];
      for (const file of files.slice(0, remaining)) {
        const check = validateImageFile(file);
        if (!check.valid) {
          toast.error(`${file.name}: ${check.error}`);
          continue;
        }
        const compressed = await compressImage(file, {
          maxSizeMB: 0.6,
          maxWidthOrHeight: 1800,
        });
        const uploadUrl = await generateUploadUrl();
        const res = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": compressed.type },
          body: compressed,
        });
        if (!res.ok) throw new Error(`Failed uploading ${file.name}`);
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        const cleanCaption = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ");
        uploaded.push({
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          storageId,
          caption: cleanCaption,
          previewUrl: URL.createObjectURL(compressed),
        });
      }
      if (uploaded.length > 0) {
        setItems((prev) => [...prev, ...uploaded]);
        toast.success(`Uploaded ${uploaded.length} image${uploaded.length === 1 ? "" : "s"}`);
      }
    } catch (err) {
      toastError(err, "Image upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payloadItems = items.map((item) => ({
        id: item.id,
        storageId: item.storageId,
        caption: item.caption.trim() || undefined,
      }));
      const cleanChems =
        layout === "chemical-manifest"
          ? chemicals.filter((c) => c.chemical.trim() || c.location.trim())
          : undefined;

      if (editingPageId) {
        await updatePage({
          pageId: editingPageId,
          title: title.trim(),
          layout,
          items: payloadItems,
          chemicals: cleanChems,
          notes: notes.trim() || undefined,
        });
        toast.success("Supplementary page updated");
      } else {
        await addPage({
          prePlanId,
          title: title.trim(),
          layout,
          items: payloadItems,
          chemicals: cleanChems,
          notes: notes.trim() || undefined,
        });
        toast.success("Supplementary page added");
      }
      setModalOpen(false);
    } catch (err) {
      toastError(err, "Failed to save supplementary page");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= pages.length) return;
    const nextOrder = [...pages];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    try {
      await reorderPages({
        prePlanId,
        orderedPageIds: nextOrder.map((p) => p._id),
      });
    } catch (err) {
      toastError(err, "Failed to reorder pages");
    }
  };

  const handleDelete = async () => {
    if (!deletingPage) return;
    try {
      await deletePage({ pageId: deletingPage._id });
      toast.success("Supplementary page deleted");
      setDeletingPage(null);
    } catch (err) {
      toastError(err, "Failed to delete page");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">
            Supplementary A3 Sheets ({pages.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            Evacuation diagrams, fire block plans, site photo grids, and chemical manifests printed after Page 1 and the tactical map.
          </p>
        </div>
        {canEdit && (
          <Button
            type="button"
            size="sm"
            onClick={openCreateModal}
            className="min-h-10 gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add A3 Sheet
          </Button>
        )}
      </div>

      {pages.length === 0 ? (
        <EmptyState
          icon={<ImageIcon />}
          title="No extra sheets yet"
          description="Add evacuation floor plans, hydrant/booster photo grids, or chemical manifests to build the full A3 truck folder pack."
          action={
            canEdit ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 gap-1.5"
                onClick={openCreateModal}
              >
                <Plus className="h-4 w-4" />
                Add First Sheet
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {pages.map((page, index) => (
            <Card key={page._id}>
              <CardHeader className="py-3 px-4 flex flex-row items-start justify-between gap-2 space-y-0">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-muted-foreground shrink-0">
                      Sheet {index + 1}
                    </span>
                    <CardTitle className="text-sm font-semibold truncate">
                      {page.title || "Untitled Sheet"}
                    </CardTitle>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {PAGE_LAYOUT_LABELS[page.layout].label}
                  </p>
                </div>

                {canEdit && (
                  <>
                    {/* Compact overflow menu on mobile to avoid overlapping the title/layout */}
                    <div className="sm:hidden shrink-0">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Actions for Sheet ${index + 1}`}
                        >
                          <EllipsisVertical className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem
                            disabled={index === 0}
                            onSelect={() => void handleMove(index, -1)}
                          >
                            <ArrowUp className="h-4 w-4" />
                            Move earlier
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={index === pages.length - 1}
                            onSelect={() => void handleMove(index, 1)}
                          >
                            <ArrowDown className="h-4 w-4" />
                            Move later
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => openEditModal(page)}>
                            <Pencil className="h-4 w-4" />
                            Edit sheet
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => setDeletingPage(page)}
                            className="text-red-600 dark:text-red-400 focus:text-red-600 dark:focus:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete sheet
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* Inline actions on sm+ */}
                    <div className="hidden sm:flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        disabled={index === 0}
                        onClick={() => void handleMove(index, -1)}
                        title="Move earlier"
                        aria-label={`Move Sheet ${index + 1} earlier`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        disabled={index === pages.length - 1}
                        onClick={() => void handleMove(index, 1)}
                        title="Move later"
                        aria-label={`Move Sheet ${index + 1} later`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs gap-1"
                        onClick={() => openEditModal(page)}
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeletingPage(page)}
                        title="Delete sheet"
                        aria-label={`Delete Sheet ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </>
                )}
              </CardHeader>

              <CardContent className="px-4 pb-4 pt-0 space-y-3">
                {page.layout === "chemical-manifest" &&
                  page.chemicals &&
                  page.chemicals.length > 0 && (
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <FlaskConical className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{page.chemicals.length} hazardous chemical manifest rows</span>
                    </div>
                  )}

                {page.items.length > 0 && (
                  <div
                    className={`grid gap-2.5 ${
                      page.items.length === 1
                        ? "grid-cols-1"
                        : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
                    }`}
                  >
                    {page.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded border bg-muted/20 p-1.5 flex flex-col gap-1"
                      >
                        {item.url ? (
                          <img
                            src={item.url}
                            alt={item.caption || page.title}
                            className={`w-full object-contain rounded bg-white ${
                              page.items.length === 1 ? "h-48 sm:h-56" : "h-28"
                            }`}
                          />
                        ) : (
                          <div className="h-28 w-full flex items-center justify-center text-xs text-muted-foreground">
                            No preview
                          </div>
                        )}
                        {item.caption && (
                          <p className="text-[11px] font-medium text-center truncate">
                            {item.caption}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {page.notes && (
                  <p className="text-xs text-muted-foreground">{page.notes}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPageId ? "Edit Supplementary Sheet" : "Add Supplementary A3 Sheet"}
        maxWidth="sm:max-w-2xl"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="page-title">Sheet Title</Label>
              <Input
                id="page-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. EVACUATION DIAGRAM / SITE PHOTOS"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="page-layout">A3 Sheet Layout</Label>
              <Select
                value={layout}
                onValueChange={(v) => setLayout(v as PrePlanPageLayout)}
              >
                <SelectTrigger id="page-layout">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PAGE_LAYOUT_LABELS) as PrePlanPageLayout[]).map((key) => (
                    <SelectItem key={key} value={key}>
                      {PAGE_LAYOUT_LABELS[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {PAGE_LAYOUT_LABELS[layout].description}
              </p>
            </div>
          </div>

          {/* Images Upload Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Diagrams / Photos ({items.length}/8)</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploading || items.length >= 8}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 gap-1.5 text-xs"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploading ? "Compressing & Uploading..." : "Upload Images"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => void handleUploadFiles(e)}
                className="hidden"
              />
            </div>

            {items.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative flex items-center gap-2 rounded border p-2 bg-muted/20"
                  >
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.caption}
                        className="h-14 w-14 rounded object-cover shrink-0 bg-white border"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded bg-muted shrink-0" />
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="text-[11px] text-muted-foreground">
                        Slot {idx + 1} caption
                      </span>
                      <Input
                        value={item.caption}
                        onChange={(e) => {
                          const val = e.target.value;
                          setItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id ? { ...it, caption: val } : it,
                            ),
                          );
                        }}
                        placeholder="Caption shown under photo"
                        className="h-7 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((it) => it.id !== item.id))
                      }
                      className="text-muted-foreground hover:text-destructive p-1"
                      title="Remove image"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Chemical Manifest Table Editor */}
          {layout === "chemical-manifest" && (
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <Label>Chemical Manifest Rows ({chemicals.length})</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() =>
                    setChemicals((prev) => [
                      ...prev,
                      {
                        chemical: "",
                        location: "",
                        hazardClass: "",
                        packingGroup: "",
                        maxQty: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3 w-3" />
                  Add Chemical
                </Button>
              </div>
              {chemicals.length > 0 && (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {chemicals.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-1.5 items-center"
                    >
                      <Input
                        className="col-span-3 h-7 text-xs"
                        placeholder="Chemical"
                        value={row.chemical}
                        onChange={(e) => {
                          const val = e.target.value;
                          setChemicals((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, chemical: val } : c)),
                          );
                        }}
                      />
                      <Input
                        className="col-span-3 h-7 text-xs"
                        placeholder="Location"
                        value={row.location}
                        onChange={(e) => {
                          const val = e.target.value;
                          setChemicals((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, location: val } : c)),
                          );
                        }}
                      />
                      <Input
                        className="col-span-2 h-7 text-xs"
                        placeholder="Class"
                        value={row.hazardClass}
                        onChange={(e) => {
                          const val = e.target.value;
                          setChemicals((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, hazardClass: val } : c)),
                          );
                        }}
                      />
                      <Input
                        className="col-span-1 h-7 text-xs"
                        placeholder="PG"
                        value={row.packingGroup}
                        onChange={(e) => {
                          const val = e.target.value;
                          setChemicals((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, packingGroup: val } : c)),
                          );
                        }}
                      />
                      <Input
                        className="col-span-2 h-7 text-xs"
                        placeholder="Max qty"
                        value={row.maxQty}
                        onChange={(e) => {
                          const val = e.target.value;
                          setChemicals((prev) =>
                            prev.map((c, i) => (i === idx ? { ...c, maxQty: val } : c)),
                          );
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setChemicals((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 flex justify-center text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="page-notes">Optional Sheet Notes</Label>
            <Textarea
              id="page-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional notes displayed on the sheet"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
              className="min-h-11 w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || uploading}
              className="min-h-11 w-full sm:w-auto"
            >
              {saving ? "Saving..." : editingPageId ? "Save Changes" : "Add Sheet"}
            </Button>
          </div>
        </form>
      </ResponsiveModal>

      <ConfirmDialog
        open={Boolean(deletingPage)}
        onOpenChange={(open) => {
          if (!open) setDeletingPage(null);
        }}
        title="Delete supplementary sheet?"
        description={`This permanently removes "${deletingPage?.title || "this sheet"}" and its uploaded images.`}
        confirmLabel="Delete Sheet"
        tone="destructive"
        onConfirm={handleDelete}
      />
    </div>
  );
}
