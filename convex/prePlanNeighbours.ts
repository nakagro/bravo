import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { getModuleUser, requireModule } from "./lib/access";

const MODULE_READ_ID = "prePlans";
const MODULE_ADMIN_ID = "prePlansAdmin";
const MAX_SECTIONS = 50;
const MAX_DOCS_PER_SECTION = 300;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_TYPE_PREFIXES = ["image/"];
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
]);

const ALLOWED_EXTENSIONS = new Set([
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv",
  "jpg", "jpeg", "png", "gif", "webp", "heic",
]);

function extensionAllowed(fileName: string): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ALLOWED_EXTENSIONS.has(ext);
}

function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function cleanName(name: string, label: string): string {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned) throw new ConvexError(`${label} is required`);
  if (cleaned.length > 80) throw new ConvexError(`${label} must be 80 characters or fewer`);
  return cleaned;
}

function actorName(user: Doc<"users">): string {
  const full = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return full || user.name || user.email || "Unknown Member";
}

const sectionValidator = v.object({
  _id: v.id("prePlanNeighbourSections"),
  name: v.string(),
  documentCount: v.number(),
});

const documentValidator = v.object({
  _id: v.id("prePlanNeighbourDocs"),
  title: v.string(),
  notes: v.optional(v.string()),
  fileName: v.string(),
  contentType: v.string(),
  size: v.number(),
  receivedAt: v.number(),
  uploadedByName: v.string(),
  url: v.union(v.string(), v.null()),
});

export const listSections = query({
  args: {},
  returns: v.array(sectionValidator),
  handler: async (ctx) => {
    if (!(await getModuleUser(ctx, MODULE_READ_ID, MODULE_ADMIN_ID))) return [];
    const sections = await ctx.db.query("prePlanNeighbourSections").take(MAX_SECTIONS);
    const out = [];
    for (const section of sections) {
      const docs = await ctx.db
        .query("prePlanNeighbourDocs")
        .withIndex("by_sectionId_and_receivedAt", (q) => q.eq("sectionId", section._id))
        .take(MAX_DOCS_PER_SECTION);
      out.push({ _id: section._id, name: section.name, documentCount: docs.length });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const listDocuments = query({
  args: { sectionId: v.id("prePlanNeighbourSections") },
  returns: v.array(documentValidator),
  handler: async (ctx, args) => {
    if (!(await getModuleUser(ctx, MODULE_READ_ID, MODULE_ADMIN_ID))) return [];
    const docs = await ctx.db
      .query("prePlanNeighbourDocs")
      .withIndex("by_sectionId_and_receivedAt", (q) => q.eq("sectionId", args.sectionId))
      .order("desc")
      .take(MAX_DOCS_PER_SECTION);
    return await Promise.all(
      docs.map(async (d) => ({
        _id: d._id,
        title: d.title,
        notes: d.notes,
        fileName: d.fileName,
        contentType: d.contentType,
        size: d.size,
        receivedAt: d.receivedAt,
        uploadedByName: d.uploadedByName,
        url: await ctx.storage.getUrl(d.storageId),
      })),
    );
  },
});

export const createSection = mutation({
  args: { name: v.string() },
  returns: v.id("prePlanNeighbourSections"),
  handler: async (ctx, args) => {
    const actor = await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const name = cleanName(args.name, "Section name");
    const key = nameKey(name);
    const clash = await ctx.db
      .query("prePlanNeighbourSections")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", key))
      .first();
    if (clash) throw new ConvexError(`A section called "${clash.name}" already exists`);
    const all = await ctx.db.query("prePlanNeighbourSections").take(MAX_SECTIONS + 1);
    if (all.length >= MAX_SECTIONS) throw new ConvexError("Too many sections");
    return await ctx.db.insert("prePlanNeighbourSections", {
      name,
      nameKey: key,
      createdBy: actor._id,
      createdAt: Date.now(),
    });
  },
});

export const renameSection = mutation({
  args: { sectionId: v.id("prePlanNeighbourSections"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const section = await ctx.db.get("prePlanNeighbourSections", args.sectionId);
    if (!section) throw new ConvexError("Section not found");
    const name = cleanName(args.name, "Section name");
    const key = nameKey(name);
    const clash = await ctx.db
      .query("prePlanNeighbourSections")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", key))
      .first();
    if (clash && clash._id !== section._id) {
      throw new ConvexError(`A section called "${clash.name}" already exists`);
    }
    await ctx.db.patch("prePlanNeighbourSections", section._id, { name, nameKey: key });
    return null;
  },
});

export const deleteSection = mutation({
  args: { sectionId: v.id("prePlanNeighbourSections") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const section = await ctx.db.get("prePlanNeighbourSections", args.sectionId);
    if (!section) throw new ConvexError("Section not found");
    const any = await ctx.db
      .query("prePlanNeighbourDocs")
      .withIndex("by_sectionId_and_receivedAt", (q) => q.eq("sectionId", section._id))
      .first();
    if (any) throw new ConvexError("Delete this section's documents first");
    await ctx.db.delete("prePlanNeighbourSections", section._id);
    return null;
  },
});

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    return await ctx.storage.generateUploadUrl();
  },
});

export const addDocument = mutation({
  args: {
    sectionId: v.id("prePlanNeighbourSections"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    title: v.string(),
    notes: v.optional(v.string()),
    receivedAt: v.number(),
  },
  returns: v.id("prePlanNeighbourDocs"),
  handler: async (ctx, args) => {
    const actor = await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const section = await ctx.db.get("prePlanNeighbourSections", args.sectionId);
    if (!section) {
      await ctx.storage.delete(args.storageId);
      throw new ConvexError("Section not found");
    }
    const meta = await ctx.db.system.get("_storage", args.storageId);
    if (!meta) throw new ConvexError("Uploaded file not found");
    const type = meta.contentType ?? "application/octet-stream";
    // Some browsers send no type for a valid Office file; fall back to the extension then.
    const typeOk =
      ALLOWED_TYPES.has(type) ||
      ALLOWED_TYPE_PREFIXES.some((p) => type.startsWith(p)) ||
      (type === "application/octet-stream" && extensionAllowed(args.fileName));
    if (!typeOk || meta.size > MAX_FILE_BYTES) {
      await ctx.storage.delete(args.storageId);
      throw new ConvexError(
        !typeOk
          ? "That file type isn't supported. Use PDF, Word, Excel, PowerPoint, text or an image."
          : "That file is too large (25 MB limit).",
      );
    }
    const existing = await ctx.db
      .query("prePlanNeighbourDocs")
      .withIndex("by_sectionId_and_receivedAt", (q) => q.eq("sectionId", section._id))
      .take(MAX_DOCS_PER_SECTION);
    if (existing.length >= MAX_DOCS_PER_SECTION) {
      await ctx.storage.delete(args.storageId);
      throw new ConvexError("This section is full");
    }
    const notes = args.notes?.trim();
    const now = Date.now();
    return await ctx.db.insert("prePlanNeighbourDocs", {
      sectionId: section._id,
      title: cleanName(args.title, "Title"),
      notes: notes ? notes.slice(0, 500) : undefined,
      fileName: args.fileName.trim().slice(0, 200) || "document",
      contentType: type,
      size: meta.size,
      storageId: args.storageId,
      receivedAt: Math.min(args.receivedAt, now),
      uploadedBy: actor._id,
      uploadedByName: actorName(actor),
      uploadedAt: now,
    });
  },
});

export const updateDocument = mutation({
  args: {
    documentId: v.id("prePlanNeighbourDocs"),
    title: v.string(),
    notes: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const doc = await ctx.db.get("prePlanNeighbourDocs", args.documentId);
    if (!doc) throw new ConvexError("Document not found");
    const notes = args.notes?.trim();
    await ctx.db.patch("prePlanNeighbourDocs", doc._id, {
      title: cleanName(args.title, "Title"),
      notes: notes ? notes.slice(0, 500) : undefined,
    });
    return null;
  },
});

export const deleteDocument = mutation({
  args: { documentId: v.id("prePlanNeighbourDocs") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireModule(ctx, MODULE_ADMIN_ID, "You do not have permission to edit pre-plans");
    const doc = await ctx.db.get("prePlanNeighbourDocs", args.documentId);
    if (!doc) throw new ConvexError("Document not found");
    await ctx.storage.delete(doc.storageId);
    await ctx.db.delete("prePlanNeighbourDocs", doc._id);
    return null;
  },
});
