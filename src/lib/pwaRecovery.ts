export const AUTO_RELOAD_STORAGE_KEY = "bravo:pwa-auto-reload-at";
export const AUTO_RELOAD_COOLDOWN_MS = 30_000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PWAUpdateBridge {
  hasWaitingUpdate: () => boolean;
  checkForUpdate: (options?: { force?: boolean; waitForInstall?: boolean }) => Promise<boolean>;
  applyUpdate: (targetPath?: string) => Promise<void>;
}

let activeBridge: PWAUpdateBridge | null = null;

export function registerPWAUpdateBridge(bridge: PWAUpdateBridge | null): void {
  activeBridge = bridge;
}

export function getPWAUpdateBridge(): PWAUpdateBridge | null {
  return activeBridge;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Returns true if we have not already attempted an automatic recovery reload
 * within the cooldown window. Prevents infinite reload loops on real bugs.
 */
export function canAutoReload(
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(AUTO_RELOAD_STORAGE_KEY);
    if (!raw) return true;
    const last = Number(raw);
    if (!Number.isFinite(last)) return true;
    return now - last >= AUTO_RELOAD_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markAutoReload(
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(AUTO_RELOAD_STORAGE_KEY, String(now));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function shouldCheckForUpdate(
  lastCheckedAt: number,
  now: number,
  minIntervalMs: number,
): boolean {
  if (lastCheckedAt <= 0) return true;
  return now - lastCheckedAt >= minIntervalMs;
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk \d+ failed/i,
  /loading css chunk \d+ failed/i,
  /chunkloaderror/i,
  /unable to preload css/i,
  /error loading dynamically imported module/i,
];

const CONVEX_SKEW_PATTERNS = [
  /could not find public function/i,
  /argumentvalidationerror/i,
  /returnsvalidationerror/i,
];

function extractErrorText(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "";
}

/**
 * True when an error comes from a stale/missing lazy JS or CSS chunk after a deploy.
 */
export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorText(error);
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * True when an error strongly suggests frontend/backend version skew
 * (either a missing lazy chunk or a Convex function/validator mismatch).
 */
export function isLikelyVersionSkewError(error: unknown): boolean {
  if (isChunkLoadError(error)) return true;
  const text = extractErrorText(error);
  if (!text) return false;
  return CONVEX_SKEW_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Trigger a single loop-guarded reload (preferring the waiting SW if registered).
 * Returns true if recovery was triggered, false if suppressed by the cooldown.
 */
export function triggerGuardedUpdateReload(options?: {
  storage?: StorageLike | null;
  now?: number;
  reload?: () => void;
  bridge?: PWAUpdateBridge | null;
}): boolean {
  const storage = options?.storage ?? getDefaultStorage();
  const now = options?.now ?? Date.now();
  if (!canAutoReload(storage, now)) {
    return false;
  }
  markAutoReload(storage, now);

  const bridge = options?.bridge !== undefined ? options.bridge : activeBridge;
  if (bridge?.hasWaitingUpdate()) {
    void bridge.applyUpdate();
    return true;
  }

  const reload =
    options?.reload ??
    (() => {
      window.location.reload();
    });
  reload();
  return true;
}
