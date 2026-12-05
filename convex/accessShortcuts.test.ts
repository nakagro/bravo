// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const MAIN_TOKEN = "main-bridge-secret-fedcba9876543210fedcba9876";

function mainPayload(
  now: number,
  o: { areaStatus?: "armed" | "disarmed" | "alarm"; sceneCanControl?: boolean; scenes?: boolean } = {},
) {
  return {
    name: "Main Station",
    panel: "inception",
    panelLabel: "Inner Range Inception",
    writesEnabled: true,
    areas: [
      { id: "main-station", name: "Station", status: o.areaStatus ?? "armed", changedAt: now, canControl: true },
    ],
    doors: [
      { id: "main-gate", name: "Carpark Gate", kind: "door", status: "secured", changedAt: now, canControl: true, supportsHold: false },
      { id: "main-turnout", name: "Turnout Entry", kind: "door", status: "secured", changedAt: now, canControl: true, supportsHold: false },
    ],
    ...(o.scenes === false
      ? {}
      : {
          scenes: [
            {
              id: "main-arrive",
              name: "Arrive",
              canControl: o.sceneCanControl ?? true,
              steps: [
                { targetKind: "area", targetId: "main-station", action: "disarm" },
                { targetKind: "door", targetId: "main-gate", action: "pulse" },
                { targetKind: "door", targetId: "main-turnout", action: "pulse" },
              ],
            },
          ],
        }),
  };
}

function bridge(t: ReturnType<typeof convexTest>, path: string, body: unknown) {
  return t.fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Access-Site": "main", Authorization: `Bearer ${MAIN_TOKEN}` },
    body: JSON.stringify(body),
  });
}

function shortcut(t: ReturnType<typeof convexTest>, token: string | null, body: unknown = { site: "main", scene: "main-arrive" }) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return t.fetch("/api/shortcuts/access", { method: "POST", headers, body: JSON.stringify(body) });
}

async function setup(payload = mainPayload(Date.now())) {
  vi.stubEnv("ACCESS_BRIDGE_MAIN_TOKEN", MAIN_TOKEN);
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    await ctx.db.insert("moduleSettings", {
      moduleId: "accessControl",
      moduleName: "Access Control",
      isEnabled: true,
      adminOnly: false,
      requiredRoles: [],
      minimumRank: "Lieutenant",
      updatedAt: Date.now(),
    });
    const ff = await ctx.db.insert("users", { firstName: "Sam", lastName: "Taylor", rank: "Firefighter" });
    const lt = await ctx.db.insert("users", { firstName: "Jordan", lastName: "Lee", rank: "Lieutenant" });
    const sharedLt = await ctx.db.insert("users", {
      firstName: "Station",
      lastName: "Phone",
      rank: "Lieutenant",
      accountType: "shared",
    });
    const admin = await ctx.db.insert("users", { firstName: "Alex", lastName: "Carter", rank: "Captain", isAdmin: true });
    return { ff, lt, sharedLt, admin };
  });
  expect((await bridge(t, "/api/access/state", { site: payload })).status).toBe(200);
  const asAdmin = t.withIdentity({ subject: ids.admin });
  await asAdmin.mutation(api.accessControl.setSiteControls, { siteId: "main", enabled: true });
  return { t, ids, asAdmin, asLt: t.withIdentity({ subject: ids.lt }) };
}

const runScene = { siteId: "main", targetKind: "scene" as const, targetId: "main-arrive", action: "run_scene" as const };

describe("access scenes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T08:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("stays off until a manager switches it on, even when the bridge allows it", async () => {
    const { asAdmin, asLt, t } = await setup();
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/turned off in BRAVO/);

    // Resetting door and area overrides must not switch scenes on.
    await asAdmin.mutation(api.accessControl.resetSiteTargetControls, { siteId: "main" });
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/turned off in BRAVO/);

    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const { commandId } = await asLt.mutation(api.accessControl.requestCommand, runScene);

    const claim = await (await bridge(t, "/api/access/claim", {})).json();
    expect(claim.command).toMatchObject({ commandId, targetKind: "scene", targetId: "main-arrive", action: "run_scene" });
  });

  it("is refused when the bridge marks it off, a step's door is off in BRAVO, or the station is in alarm", async () => {
    const { asAdmin, asLt, t } = await setup(mainPayload(Date.now(), { sceneCanControl: false }));
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/turned off at the station/);

    await bridge(t, "/api/access/state", { site: mainPayload(Date.now()) });
    await asAdmin.mutation(api.accessControl.setTargetControl, {
      siteId: "main",
      targetKind: "door",
      targetId: "main-gate",
      enabled: false,
    });
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/Carpark Gate is view-only/);
    await asAdmin.mutation(api.accessControl.setTargetControl, {
      siteId: "main",
      targetKind: "door",
      targetId: "main-gate",
      enabled: null,
    });

    await bridge(t, "/api/access/state", { site: mainPayload(Date.now(), { areaStatus: "alarm" }) });
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/in alarm/);
  });

  it("blocks a command for a door the running scene uses, even after the old 3 s window", async () => {
    const { asAdmin, asLt } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    await asLt.mutation(api.accessControl.requestCommand, runScene);
    vi.advanceTimersByTime(8_000);
    await expect(
      asLt.mutation(api.accessControl.requestCommand, {
        siteId: "main",
        targetKind: "door",
        targetId: "main-gate",
        action: "pulse",
      }),
    ).rejects.toThrow(/already in progress/);
    // Once the pending scene has passed its TTL it no longer blocks.
    vi.advanceTimersByTime(10_000);
    await asLt.mutation(api.accessControl.requestCommand, {
      siteId: "main",
      targetKind: "door",
      targetId: "main-gate",
      action: "pulse",
    });
  });

  it("drops scenes the bridge stops reporting, and logs a failed scene in activity", async () => {
    const { asAdmin, asLt, t } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const { commandId } = await asLt.mutation(api.accessControl.requestCommand, runScene);
    await bridge(t, "/api/access/claim", {});
    await bridge(t, "/api/access/result", {
      commandId,
      status: "failed",
      message: "Station disarmed · Gate opened · Turnout door failed",
    });
    const dash = await asLt.query(api.accessControl.getDashboard, {});
    expect(dash.events.some((e) => e.text.startsWith("Arrive did not finish"))).toBe(true);
    expect(dash.sites[0].scenes).toHaveLength(1);

    await bridge(t, "/api/access/state", { site: mainPayload(Date.now(), { scenes: false }) });
    expect((await asLt.query(api.accessControl.getDashboard, {})).sites[0].scenes).toEqual([]);
  });

  it("doesn't let a hung bridge block a target for ever", async () => {
    const { asAdmin, asLt, t } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    await asLt.mutation(api.accessControl.requestCommand, runScene);
    await bridge(t, "/api/access/claim", {}); // claimed, never reported
    const gate = { siteId: "main", targetKind: "door" as const, targetId: "main-gate", action: "pulse" as const };
    vi.advanceTimersByTime(30_000);
    await bridge(t, "/api/access/state", { site: mainPayload(Date.now()) });
    await expect(asLt.mutation(api.accessControl.requestCommand, gate)).rejects.toThrow(/already in progress/);
    vi.advanceTimersByTime(20_000);
    await bridge(t, "/api/access/state", { site: mainPayload(Date.now()) });
    await asLt.mutation(api.accessControl.requestCommand, gate);
  });

  it("holds off a second run of a scene just after one finished", async () => {
    const { asAdmin, asLt, t } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const { commandId } = await asLt.mutation(api.accessControl.requestCommand, runScene);
    await bridge(t, "/api/access/claim", {});
    await bridge(t, "/api/access/result", { commandId, status: "succeeded", site: mainPayload(Date.now()) });
    await expect(asLt.mutation(api.accessControl.requestCommand, runScene)).rejects.toThrow(/only just ran/);
    vi.advanceTimersByTime(11_000);
    await bridge(t, "/api/access/state", { site: mainPayload(Date.now()) });
    await asLt.mutation(api.accessControl.requestCommand, runScene);
  });

  it("records why a queued scene was refused at claim time", async () => {
    const { asAdmin, asLt, t } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const { commandId } = await asLt.mutation(api.accessControl.requestCommand, runScene);
    await bridge(t, "/api/access/state", { site: mainPayload(Date.now(), { areaStatus: "alarm" }) });
    await bridge(t, "/api/access/claim", {});
    const cmd = await t.run((ctx) => ctx.db.get(commandId));
    expect(cmd?.status).toBe("failed");
    expect(cmd?.message).toMatch(/in alarm/);
  });

  it("expires a dead pending command on request", async () => {
    const { asAdmin, asLt, t } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const { commandId } = await asLt.mutation(api.accessControl.requestCommand, runScene);
    expect(await t.mutation(internal.accessControl.expireIfStale, { commandId })).toBe(false);
    vi.advanceTimersByTime(16_000);
    expect(await t.mutation(internal.accessControl.expireIfStale, { commandId })).toBe(true);
  });
});

describe("access shortcut tokens", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("are only for active member accounts with Access Control", async () => {
    const { t, ids, asLt } = await setup();
    await expect(t.withIdentity({ subject: ids.ff }).mutation(api.accessShortcuts.generateAccessShortcutToken, {})).rejects.toThrow(
      /Access Control/,
    );
    await expect(
      t.withIdentity({ subject: ids.sharedLt }).mutation(api.accessShortcuts.generateAccessShortcutToken, {}),
    ).rejects.toThrow(/member account/);
    const token = await asLt.mutation(api.accessShortcuts.generateAccessShortcutToken, {});
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const stored = await t.run((ctx) => ctx.db.query("accessShortcutTokens").collect());
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).not.toBe(token);
  });

  it("run a scene end to end and report the bridge's result", async () => {
    const { t, asAdmin, asLt } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const token = await asLt.mutation(api.accessShortcuts.generateAccessShortcutToken, {});

    expect((await shortcut(t, null)).status).toBe(401);
    expect((await shortcut(t, "nope")).status).toBe(401);
    expect((await shortcut(t, token, { site: "main" })).status).toBe(400);

    const pending = shortcut(t, token);
    // Play the bridge while the shortcut waits.
    let claimed: { commandId: string } | null = null;
    for (let i = 0; i < 40 && !claimed; i++) {
      await new Promise((r) => setTimeout(r, 50));
      claimed = (await (await bridge(t, "/api/access/claim", {})).json()).command;
    }
    expect(claimed).not.toBeNull();
    const audit = await t.run((ctx) => ctx.db.query("accessAuditLog").collect());
    expect(audit[0].via).toBe("shortcut");
    expect((claimed as unknown as { actorName: string }).actorName).toBe("Jordan Lee (shortcut)");
    await bridge(t, "/api/access/result", {
      commandId: claimed!.commandId,
      status: "succeeded",
      message: "Station disarmed · Gate opened · Turnout door opened",
    });
    const res = await pending;
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: "Station disarmed · Gate opened · Turnout door opened" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    // A second tap inside 10 s is rate limited.
    expect((await shortcut(t, token)).status).toBe(429);
  });

  it("don't use up the rate limit on a refused tap", async () => {
    const { t, asLt } = await setup();
    const token = await asLt.mutation(api.accessShortcuts.generateAccessShortcutToken, {});
    // Scene not switched on yet: refused, twice in a row, and never counted.
    for (let i = 0; i < 2; i++) {
      const res = await shortcut(t, token);
      expect(res.status).toBe(409);
      expect((await res.json()).message).toMatch(/turned off in BRAVO/);
    }
    const [row] = await t.run((ctx) => ctx.db.query("accessShortcutTokens").collect());
    expect(row.recentCalls ?? []).toEqual([]);
    expect(row.lastUsedAt).toBeUndefined();
  });

  it("stop working when the member loses Access Control or is disabled", async () => {
    const { t, ids, asAdmin, asLt } = await setup();
    await asAdmin.mutation(api.accessControl.setSceneControl, { siteId: "main", sceneId: "main-arrive", enabled: true });
    const token = await asLt.mutation(api.accessShortcuts.generateAccessShortcutToken, {});

    await t.run((ctx) => ctx.db.patch(ids.lt, { rank: "Firefighter" }));
    expect((await shortcut(t, token)).status).toBe(403);
    await t.run((ctx) => ctx.db.patch(ids.lt, { rank: "Lieutenant" }));

    await asAdmin.mutation(api.users.setUserDisabled, { userId: ids.lt, isDisabled: true });
    expect(await t.run((ctx) => ctx.db.query("accessShortcutTokens").collect())).toEqual([]);
    expect((await shortcut(t, token)).status).toBe(401);
  });

  it("can be revoked by an admin", async () => {
    const { ids, asAdmin, asLt } = await setup();
    await asLt.mutation(api.accessShortcuts.generateAccessShortcutToken, {});
    await expect(asLt.mutation(api.accessShortcuts.revokeAccessShortcutTokenFor, { userId: ids.lt })).rejects.toThrow();
    await asAdmin.mutation(api.accessShortcuts.revokeAccessShortcutTokenFor, { userId: ids.lt });
    expect(await asLt.query(api.accessShortcuts.getMyAccessShortcut, {})).toMatchObject({ allowed: true, hasToken: false });
  });
});
