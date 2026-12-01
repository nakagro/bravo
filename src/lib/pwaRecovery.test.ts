import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_RELOAD_COOLDOWN_MS,
  AUTO_RELOAD_STORAGE_KEY,
  canAutoReload,
  getPWAUpdateBridge,
  isChunkLoadError,
  isLikelyVersionSkewError,
  markAutoReload,
  registerPWAUpdateBridge,
  shouldCheckForUpdate,
  triggerGuardedUpdateReload,
  type StorageLike,
} from "./pwaRecovery";
import {
  _setActiveDirtyDraftCountForTest,
  hasActiveDirtyDraft,
} from "@/hooks/useDirtyDraftGuard";

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

afterEach(() => {
  registerPWAUpdateBridge(null);
  _setActiveDirtyDraftCountForTest(0);
});

describe("auto-reload cooldown guard", () => {
  it("allows auto-reload when no previous attempt is recorded", () => {
    const storage = createMemoryStorage();
    expect(canAutoReload(storage, 100_000)).toBe(true);
  });

  it("blocks repeat auto-reloads within the cooldown window and re-allows afterwards", () => {
    const storage = createMemoryStorage();
    const t0 = 1_000_000;
    markAutoReload(storage, t0);

    expect(canAutoReload(storage, t0 + 1_000)).toBe(false);
    expect(canAutoReload(storage, t0 + AUTO_RELOAD_COOLDOWN_MS - 1)).toBe(false);
    expect(canAutoReload(storage, t0 + AUTO_RELOAD_COOLDOWN_MS)).toBe(true);
  });

  it("treats corrupt stored values as expired", () => {
    const storage = createMemoryStorage();
    storage.setItem(AUTO_RELOAD_STORAGE_KEY, "not-a-number");
    expect(canAutoReload(storage, 50_000)).toBe(true);
  });

  it("returns false safely when storage is unavailable or throws", () => {
    expect(canAutoReload(null, 50_000)).toBe(false);
    const broken: StorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(canAutoReload(broken, 50_000)).toBe(false);
    expect(() => markAutoReload(broken, 50_000)).not.toThrow();
  });
});

describe("shouldCheckForUpdate", () => {
  it("always allows the first check and throttles subsequent checks", () => {
    expect(shouldCheckForUpdate(0, 10_000, 60_000)).toBe(true);
    expect(shouldCheckForUpdate(10_000, 50_000, 60_000)).toBe(false);
    expect(shouldCheckForUpdate(10_000, 70_000, 60_000)).toBe(true);
  });
});

describe("error classification", () => {
  it("identifies Vite, Safari, and CSS preload chunk load errors", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://app.example/assets/HosesPage-abc.js",
        ),
      ),
    ).toBe(true);
    expect(
      isChunkLoadError(new TypeError("Importing a module script failed.")),
    ).toBe(true);
    expect(
      isChunkLoadError(new Error("Unable to preload CSS for /assets/main.css")),
    ).toBe(true);
    expect(isChunkLoadError(new Error("ChunkLoadError: Loading chunk 42 failed"))).toBe(
      true,
    );
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined"))).toBe(
      false,
    );
  });

  it("identifies Convex backend skew errors as version skew", () => {
    expect(
      isLikelyVersionSkewError(
        new Error("[CONVEX Q(hoses:list)] Could not find public function for 'hoses:list'"),
      ),
    ).toBe(true);
    expect(
      isLikelyVersionSkewError(
        new Error("[CONVEX M(events:save)] ArgumentValidationError: Object is missing field"),
      ),
    ).toBe(true);
    expect(
      isLikelyVersionSkewError(
        new Error("ReturnsValidationError: Unexpected value"),
      ),
    ).toBe(true);
    expect(
      isLikelyVersionSkewError(new Error("Something unrelated broke")),
    ).toBe(false);
  });
});

describe("triggerGuardedUpdateReload", () => {
  it("prefers applying a waiting service worker over a raw reload and enforces cooldown", () => {
    const storage = createMemoryStorage();
    const applyUpdate = vi.fn(async () => {});
    const reload = vi.fn();

    registerPWAUpdateBridge({
      hasWaitingUpdate: () => true,
      checkForUpdate: async () => true,
      applyUpdate,
    });
    expect(getPWAUpdateBridge()).not.toBeNull();

    const first = triggerGuardedUpdateReload({ storage, now: 100_000, reload });
    expect(first).toBe(true);
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();

    // Second attempt inside cooldown is suppressed so real bugs never loop
    const second = triggerGuardedUpdateReload({ storage, now: 105_000, reload });
    expect(second).toBe(false);
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("falls back to reload when no waiting service worker exists", () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();

    registerPWAUpdateBridge({
      hasWaitingUpdate: () => false,
      checkForUpdate: async () => false,
      applyUpdate: async () => {},
    });

    const triggered = triggerGuardedUpdateReload({ storage, now: 200_000, reload });
    expect(triggered).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("dirty draft tracking", () => {
  it("reports whether any draft editor is currently dirty", () => {
    expect(hasActiveDirtyDraft()).toBe(false);
    _setActiveDirtyDraftCountForTest(1);
    expect(hasActiveDirtyDraft()).toBe(true);
    _setActiveDirtyDraftCountForTest(0);
    expect(hasActiveDirtyDraft()).toBe(false);
  });
});
