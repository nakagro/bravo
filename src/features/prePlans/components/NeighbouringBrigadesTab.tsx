import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ExternalLink, FileText, FolderOpen, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { InventorySearch } from "@/components/shared/InventorySearch";
import { ResponsiveModal } from "@/components/shared/ResponsiveModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/dateFormat";
import { toastError } from "@/lib/errors";
import { cn } from "@/lib/utils";

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim() || name;
}

function todayInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

type DocRow = NonNullable<ReturnType<typeof useDocs>>[number];
function useDocs(sectionId: Id<"prePlanNeighbourSections"> | null) {
  return useQuery(
    api.prePlanNeighbours.listDocuments,
    sectionId ? { sectionId } : "skip",
  );
}

export function NeighbouringBrigadesTab({ canEdit }: { canEdit: boolean }) {
  const sections = useQuery(api.prePlanNeighbours.listSections);
  const [selectedId, setSelectedId] = useState<Id<"prePlanNeighbourSections"> | null>(null);
  const activeId = useMemo(() => {
    if (!sections || sections.length === 0) return null;
    return sections.some((s) => s._id === selectedId) ? selectedId : sections[0]._id;
  }, [sections, selectedId]);
  const active = sections?.find((s) => s._id === activeId) ?? null;
  const docs = useDocs(activeId);

  const [search, setSearch] = useState("");
  const [sectionModal, setSectionModal] = useState<"create" | "rename" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editDoc, setEditDoc] = useState<DocRow | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<DocRow | null>(null);
  const [deleteSectionOpen, setDeleteSectionOpen] = useState(false);

  const deleteDocument = useMutation(api.prePlanNeighbours.deleteDocument);
  const deleteSection = useMutation(api.prePlanNeighbours.deleteSection);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!docs) return docs;
    if (!q) return docs;
    return docs.filter((d) =>
      [d.title, d.fileName, d.notes ?? ""].some((t) => t.toLowerCase().includes(q)),
    );
  }, [docs, search]);

  if (sections === undefined) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Plans received from neighbouring brigades. These are kept as supplied and are not edited here.
      </p>

      {sections.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="No neighbouring brigades yet"
          description={
            canEdit
              ? "Add a section for a brigade, then upload the plans they send us."
              : "Nothing has been added yet."
          }
          actionLabel={canEdit ? "Add a brigade" : undefined}
          onAction={canEdit ? () => setSectionModal("create") : undefined}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {sections.map((section) => (
              <button
                key={section._id}
                type="button"
                onClick={() => {
                  setSelectedId(section._id);
                  setSearch("");
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                  section._id === activeId
                    ? "border-red-600 bg-red-600 text-white"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                {section.name}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    section._id === activeId ? "bg-white/20" : "bg-muted text-muted-foreground",
                  )}
                >
                  {section.documentCount}
                </span>
              </button>
            ))}
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 gap-1.5"
                onClick={() => setSectionModal("create")}
              >
                <Plus className="h-4 w-4" />
                Add brigade
              </Button>
            )}
          </div>

          {active && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{active.name}</h2>
                  {canEdit && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Rename ${active.name}`}
                        onClick={() => setSectionModal("rename")}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${active.name}`}
                        onClick={() => setDeleteSectionOpen(true)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
                {canEdit && (
                  <Button type="button" className="min-h-11 gap-1.5" onClick={() => setUploadOpen(true)}>
                    <Upload className="h-4 w-4" />
                    Upload plans
                  </Button>
                )}
              </div>

              {(docs?.length ?? 0) > 3 && (
                <InventorySearch
                  value={search}
                  onChange={setSearch}
                  placeholder={`Search ${active.name} plans`}
                  debounceMs={150}
                />
              )}

              {filteredDocs === undefined ? (
                <Skeleton className="h-24 w-full" />
              ) : filteredDocs.length === 0 ? (
                <EmptyState
                  size="sm"
                  icon={<FileText />}
                  title={docs && docs.length > 0 ? "No matches" : `No plans from ${active.name} yet`}
                  actionLabel={canEdit && !(docs && docs.length > 0) ? "Upload plans" : undefined}
                  onAction={canEdit ? () => setUploadOpen(true) : undefined}
                />
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {filteredDocs.map((d) => (
                    <li key={d._id} className="flex items-start gap-3 p-3 sm:p-4">
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-medium">{d.title}</p>
                        <p className="break-all text-xs text-muted-foreground">
                          {d.fileName} · {formatSize(d.size)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Received {formatDate(d.receivedAt)} · added by {d.uploadedByName}
                        </p>
                        {d.notes && <p className="mt-1 text-sm">{d.notes}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {d.url && (
                          <Button asChild variant="outline" size="sm" className="min-h-11 gap-1.5">
                            <a href={d.url} target="_blank" rel="noreferrer">
                              <ExternalLink className="h-4 w-4" />
                              <span className="hidden sm:inline">Open</span>
                            </a>
                          </Button>
                        )}
                        {canEdit && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${d.title}`}
                              onClick={() => setEditDoc(d)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${d.title}`}
                              onClick={() => setDeleteDoc(d)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {canEdit && (
        <>
          <SectionModal
            mode={sectionModal}
            current={active}
            onClose={() => setSectionModal(null)}
            onCreated={(id) => setSelectedId(id)}
          />
          {active && (
            <UploadModal
              open={uploadOpen}
              sectionId={active._id}
              sectionName={active.name}
              onClose={() => setUploadOpen(false)}
            />
          )}
          <EditDocModal doc={editDoc} onClose={() => setEditDoc(null)} />
          <ConfirmDialog
            open={deleteDoc !== null}
            onOpenChange={(o) => !o && setDeleteDoc(null)}
            title="Delete this plan?"
            description={deleteDoc ? `"${deleteDoc.title}" will be removed for everyone.` : undefined}
            confirmLabel="Delete"
            tone="destructive"
            onConfirm={async () => {
              if (!deleteDoc) return;
              try {
                await deleteDocument({ documentId: deleteDoc._id });
              } catch (e) {
                toastError(e, "Could not delete");
                throw e;
              }
            }}
          />
          <ConfirmDialog
            open={deleteSectionOpen}
            onOpenChange={setDeleteSectionOpen}
            title={`Delete ${active?.name ?? "section"}?`}
            description="Only an empty section can be deleted. Delete its plans first."
            confirmLabel="Delete section"
            tone="destructive"
            onConfirm={async () => {
              if (!active) return;
              try {
                await deleteSection({ sectionId: active._id });
                setSelectedId(null);
              } catch (e) {
                toastError(e, "Could not delete section");
                throw e;
              }
            }}
          />
        </>
      )}
    </div>
  );
}

function SectionModal({
  mode,
  current,
  onClose,
  onCreated,
}: {
  mode: "create" | "rename" | null;
  current: { _id: Id<"prePlanNeighbourSections">; name: string } | null;
  onClose: () => void;
  onCreated: (id: Id<"prePlanNeighbourSections">) => void;
}) {
  const createSection = useMutation(api.prePlanNeighbours.createSection);
  const renameSection = useMutation(api.prePlanNeighbours.renameSection);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [seededFor, setSeededFor] = useState<string | null>(null);
  const seedKey = mode ? `${mode}:${current?._id ?? ""}` : null;
  if (seedKey !== seededFor) {
    setSeededFor(seedKey);
    setName(mode === "rename" ? (current?.name ?? "") : "");
  }

  const save = async () => {
    setBusy(true);
    try {
      if (mode === "rename" && current) {
        await renameSection({ sectionId: current._id, name });
      } else {
        onCreated(await createSection({ name }));
      }
      onClose();
    } catch (e) {
      toastError(e, "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveModal
      open={mode !== null}
      onClose={onClose}
      title={mode === "rename" ? "Rename brigade" : "Add a brigade"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!name.trim()} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <Field>
        <FieldLabel htmlFor="nb-section-name">Brigade name</FieldLabel>
        <Input
          id="nb-section-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Werribee"
          maxLength={80}
          autoFocus
        />
      </Field>
    </ResponsiveModal>
  );
}

function UploadModal({
  open,
  sectionId,
  sectionName,
  onClose,
}: {
  open: boolean;
  sectionId: Id<"prePlanNeighbourSections">;
  sectionName: string;
  onClose: () => void;
}) {
  const generateUploadUrl = useMutation(api.prePlanNeighbours.generateUploadUrl);
  const addDocument = useMutation(api.prePlanNeighbours.addDocument);
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [received, setReceived] = useState(todayInput);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setFiles([]);
    setTitle("");
    setNotes("");
    onClose();
  };

  const pick = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    const tooBig = picked.filter((f) => f.size > MAX_FILE_BYTES);
    if (tooBig.length) {
      toastError(new Error(`${tooBig.map((f) => f.name).join(", ")} is over the 25 MB limit`), "File too large");
    }
    const ok = picked.filter((f) => f.size <= MAX_FILE_BYTES);
    setFiles(ok);
    setTitle(ok.length === 1 ? titleFromFileName(ok[0].name) : "");
  };

  const save = async () => {
    setBusy(true);
    const receivedAt = new Date(`${received}T12:00:00`).getTime();
    const failed: File[] = [];
    for (const file of files) {
      try {
        const url = await generateUploadUrl();
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!res.ok) throw new Error(`Upload failed (${res.status})`);
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        await addDocument({
          sectionId,
          storageId,
          fileName: file.name,
          title: files.length === 1 && title.trim() ? title : titleFromFileName(file.name),
          notes: files.length === 1 ? notes : undefined,
          receivedAt: Number.isFinite(receivedAt) ? receivedAt : Date.now(),
        });
      } catch (e) {
        failed.push(file);
        toastError(e, `Could not upload ${file.name}`);
      }
    }
    setBusy(false);
    if (failed.length === 0) close();
    else setFiles(failed);
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={close}
      title={`Upload plans: ${sectionName}`}
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button loading={busy} disabled={files.length === 0} onClick={save}>
            Upload{files.length > 1 ? ` ${files.length}` : ""}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field>
          <FieldLabel htmlFor="nb-files">Files</FieldLabel>
          <input
            ref={inputRef}
            id="nb-files"
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,image/*"
            onChange={(e) => pick(e.target.files)}
            className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-muted file:px-3 file:py-2"
          />
          <FieldDescription>
            PDF, Word, Excel, PowerPoint or images, up to 25 MB each. Files are stored as supplied.
          </FieldDescription>
        </Field>
        {files.length > 1 && (
          <ul className="space-y-1 text-sm">
            {files.map((f) => (
              <li key={f.name} className="flex items-center justify-between gap-2">
                <span className="truncate">{f.name}</span>
                <Badge variant="secondary">{formatSize(f.size)}</Badge>
              </li>
            ))}
          </ul>
        )}
        {files.length === 1 && (
          <Field>
            <FieldLabel htmlFor="nb-title">Title</FieldLabel>
            <Input id="nb-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="nb-received">Date received</FieldLabel>
          <Input
            id="nb-received"
            type="date"
            value={received}
            max={todayInput()}
            onChange={(e) => setReceived(e.target.value)}
          />
        </Field>
        {files.length === 1 && (
          <Field>
            <FieldLabel htmlFor="nb-notes">Notes (optional)</FieldLabel>
            <Textarea id="nb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} />
          </Field>
        )}
      </div>
    </ResponsiveModal>
  );
}

function EditDocModal({ doc, onClose }: { doc: DocRow | null; onClose: () => void }) {
  const updateDocument = useMutation(api.prePlanNeighbours.updateDocument);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [seeded, setSeeded] = useState<string | null>(null);
  if ((doc?._id ?? null) !== seeded) {
    setSeeded(doc?._id ?? null);
    setTitle(doc?.title ?? "");
    setNotes(doc?.notes ?? "");
  }

  const save = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await updateDocument({ documentId: doc._id, title, notes });
      onClose();
    } catch (e) {
      toastError(e, "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveModal
      open={doc !== null}
      onClose={onClose}
      title="Edit details"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!title.trim()} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field>
          <FieldLabel htmlFor="nb-edit-title">Title</FieldLabel>
          <Input id="nb-edit-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
        </Field>
        <Field>
          <FieldLabel htmlFor="nb-edit-notes">Notes</FieldLabel>
          <Textarea id="nb-edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} />
        </Field>
        <p className="text-xs text-muted-foreground">
          The file itself can't be changed. To replace it, upload the new version and delete this one.
        </p>
      </div>
    </ResponsiveModal>
  );
}
