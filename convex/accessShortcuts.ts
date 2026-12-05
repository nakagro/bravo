import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { assertCanManageTargetUser, getActiveUser, requireAdmin, randomToken, requireUser, sha256Hex } from "./lib/access";
import {
  ACCESS_SHORTCUT_MAX_PER_HOUR,
  ACCESS_SHORTCUT_MIN_GAP_MS,
  commandStatusValidator,
} from "./lib/accessControlValidators";
import {
  accessControlActorName,
  accessControlMemberAllowed,
  queueAccessCommand,
  requireAccessControlManager,
} from "./accessControl";

// One-tap access shortcuts: a member's iOS Shortcut posts to
// /api/shortcuts/access with a Bearer token and a scene id, and the station
// bridge runs that scene. Plan: docs/plans/access-shortcut-scenes.md.

const HOUR_MS = 60 * 60 * 1000;

/** Delete every access shortcut token a member holds. Used on revoke, disable and delete. */
export async function deleteAccessShortcutTokens(ctx: MutationCtx, userId: Id<"users">) {
  const tokens = await ctx.db
    .query("accessShortcutTokens")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  for (const token of tokens) {
    await ctx.db.delete("accessShortcutTokens", token._id);
  }
}

/** The caller's own token info. Never the token itself: only its hash is stored. */
export const getMyAccessShortcut = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      allowed: v.boolean(),
      hasToken: v.boolean(),
      createdAt: v.optional(v.number()),
      lastUsedAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx) => {
    const user = await getActiveUser(ctx);
    if (!user) return null;
    const allowed = await accessControlMemberAllowed(ctx, user);
    const token = await ctx.db
      .query("accessShortcutTokens")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .first();
    return {
      allowed,
      hasToken: token !== null,
      ...(token ? { createdAt: token.createdAt } : {}),
      ...(token?.lastUsedAt !== undefined ? { lastUsedAt: token.lastUsedAt } : {}),
    };
  },
});

/** Make a new token for the caller, replacing any old one. Returned once, then only its hash is kept. */
export const generateAccessShortcutToken = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (!(await accessControlMemberAllowed(ctx, user))) {
      throw new ConvexError("Access shortcuts need Access Control and a member account");
    }
    await deleteAccessShortcutTokens(ctx, user._id);
    const token = randomToken(32);
    await ctx.db.insert("accessShortcutTokens", {
      userId: user._id,
      tokenHash: await sha256Hex(token),
      createdAt: Date.now(),
    });
    return token;
  },
});

/** Stop the caller's shortcuts working. */
export const revokeMyAccessShortcutToken = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await deleteAccessShortcutTokens(ctx, user._id);
    return null;
  },
});

/** An admin stops a member's shortcuts working, e.g. for a lost phone. */
export const revokeAccessShortcutTokenFor = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await requireAdmin(ctx, "revoke access shortcuts");
    // Also honours Access Control's super-admin-only lock.
    const actor = await requireAccessControlManager(ctx, "revoke access shortcuts");
    const target = await ctx.db.get("users", userId);
    if (target) assertCanManageTargetUser(actor, target, "revoke access shortcuts for");
    await deleteAccessShortcutTokens(ctx, userId);
    return null;
  },
});

const runResultValidator = v.union(
  v.object({
    ok: v.literal(true),
    commandId: v.id("accessCommands"),
  }),
  v.object({
    ok: v.literal(false),
    httpStatus: v.number(),
    message: v.string(),
  }),
);

/**
 * Check the token, its owner and the rate limit, then queue the scene, all in
 * one transaction so two quick taps can't both slip past the limit.
 */
export const runShortcutScene = internalMutation({
  args: {
    tokenHash: v.string(),
    siteId: v.string(),
    sceneId: v.string(),
  },
  returns: runResultValidator,
  handler: async (ctx, args) => {
    const now = Date.now();
    const token = await ctx.db
      .query("accessShortcutTokens")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!token) return { ok: false as const, httpStatus: 401, message: "Shortcut token not recognised" };

    // Re-checked on every call: a demotion, disable or module change kills the shortcut.
    const user = await ctx.db.get("users", token.userId);
    if (!user || !(await accessControlMemberAllowed(ctx, user))) {
      return { ok: false as const, httpStatus: 403, message: "Your account can't use Access Control" };
    }

    const recent = (token.recentCalls ?? []).filter((t) => now - t < HOUR_MS);
    const last = recent.length > 0 ? Math.max(...recent) : 0;
    if (now - last < ACCESS_SHORTCUT_MIN_GAP_MS) {
      return { ok: false as const, httpStatus: 429, message: "Too soon. Wait a few seconds and try again." };
    }
    if (recent.length >= ACCESS_SHORTCUT_MAX_PER_HOUR) {
      return { ok: false as const, httpStatus: 429, message: "Shortcut limit reached for this hour. Use BRAVO." };
    }
    // Queue first: a refused tap (scene off, station in alarm, target busy)
    // must not use up the rate limit or count as a use. The token row was
    // read above, so concurrent taps still conflict and retry under OCC.
    // Only refusals (ConvexError) are caught; anything else throws and rolls
    // the whole call back.
    let commandId: Id<"accessCommands">;
    try {
      ({ commandId } = await queueAccessCommand(ctx, {
        userId: user._id,
        actorName: accessControlActorName(user),
        via: "shortcut",
        siteId: args.siteId,
        targetKind: "scene",
        targetId: args.sceneId,
        action: "run_scene",
      }));
    } catch (error) {
      if (error instanceof ConvexError) {
        return { ok: false as const, httpStatus: 409, message: String(error.data) };
      }
      throw error;
    }

    // The server kill switch records the refusal as an already-failed command.
    const cmd = await ctx.db.get("accessCommands", commandId);
    if (cmd?.status === "failed") {
      return { ok: false as const, httpStatus: 503, message: cmd.message ?? "Remote control is switched off" };
    }

    await ctx.db.patch("accessShortcutTokens", token._id, {
      recentCalls: [...recent, now],
      lastUsedAt: now,
    });
    return { ok: true as const, commandId };
  },
});

/** Where a shortcut's command is up to. */
export const getShortcutCommand = internalQuery({
  args: { commandId: v.id("accessCommands") },
  returns: v.union(
    v.null(),
    v.object({
      status: commandStatusValidator,
      targetName: v.string(),
      expiresAt: v.number(),
      message: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { commandId }) => {
    const cmd = await ctx.db.get("accessCommands", commandId);
    if (!cmd) return null;
    return {
      status: cmd.status,
      targetName: cmd.targetName,
      expiresAt: cmd.expiresAt,
      ...(cmd.message !== undefined ? { message: cmd.message } : {}),
    };
  },
});
