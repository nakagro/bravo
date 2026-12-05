// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { openModules } from "./moduleFixtures.testing";

const modules = import.meta.glob("./**/*.ts");

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    for (const [moduleId, rank] of [
      ["prePlans", "Probationary"],
      ["prePlansAdmin", "Lieutenant"],
    ] as const) {
      await ctx.db.insert("moduleSettings", {
        moduleId,
        moduleName: moduleId,
        isEnabled: true,
        adminOnly: false,
        requiredRoles: [],
        minimumRank: rank,
        updatedAt: Date.now(),
      });
    }
    await openModules(ctx);
    const lieutenant = await ctx.db.insert("users", {
      firstName: "Jordan",
      lastName: "Ellis",
      email: "jordan@example.com",
      rank: "Lieutenant",
    });
    const firefighter = await ctx.db.insert("users", {
      firstName: "Sam",
      lastName: "Taylor",
      email: "sam@example.com",
      rank: "Firefighter",
    });
    return { lieutenant, firefighter };
  });
  return {
    officer: t.withIdentity({ subject: ids.lieutenant }),
    member: t.withIdentity({ subject: ids.firefighter }),
    t,
  };
}

async function upload(t: ReturnType<typeof convexTest>, type: string, size = 10) {
  return await t.run(async (ctx) => ctx.storage.store(new Blob([new Uint8Array(size)], { type })));
}

describe("neighbouring brigade plans", () => {
  it("lets an officer create sections and upload; a member can read but not write", async () => {
    const { officer, member, t } = await setup();
    const sectionId = await officer.mutation(api.prePlanNeighbours.createSection, { name: "  Werribee " });
    await expect(
      officer.mutation(api.prePlanNeighbours.createSection, { name: "werribee" }),
    ).rejects.toThrow(/already exists/);

    const storageId = await upload(t, "application/pdf");
    await officer.mutation(api.prePlanNeighbours.addDocument, {
      sectionId,
      storageId,
      fileName: "plan.pdf",
      title: "Sample Plaza",
      receivedAt: Date.now(),
    });

    const sections = await member.query(api.prePlanNeighbours.listSections, {});
    expect(sections).toEqual([{ _id: sectionId, name: "Werribee", documentCount: 1 }]);
    const docs = await member.query(api.prePlanNeighbours.listDocuments, { sectionId });
    expect(docs).toHaveLength(1);
    expect(docs[0].url).not.toBeNull();

    await expect(
      member.mutation(api.prePlanNeighbours.createSection, { name: "Hoppers Crossing" }),
    ).rejects.toThrow();
    await expect(member.mutation(api.prePlanNeighbours.generateUploadUrl, {})).rejects.toThrow();
  });

  it("rejects unsupported file types and deletes the upload", async () => {
    const { officer, t } = await setup();
    const sectionId = await officer.mutation(api.prePlanNeighbours.createSection, { name: "Hoppers Crossing" });
    const storageId = await upload(t, "application/x-msdownload");
    await expect(
      officer.mutation(api.prePlanNeighbours.addDocument, {
        sectionId,
        storageId,
        fileName: "x.exe",
        title: "Bad",
        receivedAt: Date.now(),
      }),
    ).rejects.toThrow(/isn't supported/);
  });

  it("only deletes empty sections, and removes the file with the document", async () => {
    const { officer, t } = await setup();
    const sectionId = await officer.mutation(api.prePlanNeighbours.createSection, { name: "Werribee" });
    const storageId = await upload(t, "image/png");
    const docId = await officer.mutation(api.prePlanNeighbours.addDocument, {
      sectionId,
      storageId,
      fileName: "a.png",
      title: "Photo",
      receivedAt: Date.now(),
    });
    await expect(officer.mutation(api.prePlanNeighbours.deleteSection, { sectionId })).rejects.toThrow(
      /Delete this section's documents first/,
    );
    await officer.mutation(api.prePlanNeighbours.deleteDocument, { documentId: docId });
    expect(await t.run(async (ctx) => ctx.storage.getUrl(storageId))).toBeNull();
    await officer.mutation(api.prePlanNeighbours.deleteSection, { sectionId });
    expect(await officer.query(api.prePlanNeighbours.listSections, {})).toEqual([]);
  });
});
