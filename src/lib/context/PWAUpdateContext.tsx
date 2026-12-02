import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import {
  registerPWAUpdateBridge,
  shouldCheckForUpdate,
} from "@/lib/pwaRecovery";

// Periodic check keeps long-lived desktop tabs and 24/7 kiosk tablets current
// without hammering mobile batteries.
export const UPDATE_CHECK_INTERVAL_MS = 15 * 60_000;
// Throttle visibilitychange / online checks so rapid app switching does not
// repeatedly hit /sw.js.
export const MIN_AUTO_CHECK_GAP_MS = 60_000;
// Safety fallback in case controllerchange never fires after SKIP_WAITING.
const APPLY_NAVIGATION_FALLBACK_MS = 2_500;
// Cap registration.update() so ErrorBoundary never stalls on flaky mobile signal.
const UPDATE_FETCH_TIMEOUT_MS = 3_000;
// Max wait when a fresh SW was found and is actively downloading/installing.
const INSTALL_WAIT_TIMEOUT_MS = 6_000;

export interface CheckForUpdateOptions {
  /** Bypass the 60s throttle (used by manual checks and ErrorBoundary recovery). */
  force?: boolean;
  /** If update() triggers a new installing SW, wait briefly for it to reach waiting. */
  waitForInstall?: boolean;
}

export interface PWAUpdateContextValue {
  offlineReady: boolean;
  needRefresh: boolean;
  bannerDismissed: boolean;
  isChecking: boolean;
  isApplying: boolean;
  lastCheckedAt: number | null;
  checkForUpdate: (options?: CheckForUpdateOptions) => Promise<boolean>;
  applyUpdate: (targetPath?: string) => Promise<void>;
  dismissBanner: () => void;
  close: () => void;
}

const defaultValue: PWAUpdateContextValue = {
  offlineReady: false,
  needRefresh: false,
  bannerDismissed: false,
  isChecking: false,
  isApplying: false,
  lastCheckedAt: null,
  checkForUpdate: async () => false,
  applyUpdate: async () => {},
  dismissBanner: () => {},
  close: () => {},
};

const PWAUpdateContext = createContext<PWAUpdateContextValue>(defaultValue);

function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(completed);
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);
    promise.then(
      () => finish(true),
      () => finish(false),
    );
  });
}

function waitForWorkerInstalled(
  worker: ServiceWorker,
  timeoutMs = INSTALL_WAIT_TIMEOUT_MS,
): Promise<boolean> {
  if (worker.state === "installed") return Promise.resolve(true);
  if (worker.state === "redundant" || worker.state === "activated") {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (installed: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.removeEventListener("statechange", onStateChange);
      resolve(installed);
    };

    const onStateChange = () => {
      if (worker.state === "installed") {
        finish(true);
      } else if (worker.state === "redundant" || worker.state === "activated") {
        finish(false);
      }
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);
    worker.addEventListener("statechange", onStateChange);
  });
}

export function PWAUpdateProvider({ children }: { children: ReactNode }) {
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const isApplyingRef = useRef(false);
  const hasNavigatedRef = useRef(false);
  const controllerSwitchedRef = useRef(false);
  const pendingTargetPathRef = useRef<string | null>(null);
  const lastAutoCheckAtRef = useRef(0);
  const needRefreshRef = useRef(false);
  const fallbackTimerRef = useRef<number | null>(null);

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);

  const performNavigation = useCallback(() => {
    if (hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const targetPath = pendingTargetPathRef.current;
    if (targetPath) {
      window.location.assign(targetPath);
    } else {
      window.location.reload();
    }
  }, []);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swScriptUrl, registration) {
      console.log("SW registered:", swScriptUrl);
      registrationRef.current = registration;
      if (registration?.waiting) {
        needRefreshRef.current = true;
        setNeedRefresh(true);
      }
    },
    onNeedRefresh() {
      needRefreshRef.current = true;
      // Surface the banner again if a newer deploy arrives after an earlier dismiss.
      setBannerDismissed(false);
    },
    onNeedReload() {
      // Only reload/navigate if THIS tab initiated the update. If another tab
      // activated the waiting SW, keep this tab undisturbed until its next
      // navigation or manual refresh.
      if (isApplyingRef.current) {
        performNavigation();
      } else {
        controllerSwitchedRef.current = true;
        needRefreshRef.current = true;
        setNeedRefresh(true);
        setBannerDismissed(false);
      }
    },
    onRegisterError(error: unknown) {
      console.log("SW registration error", error);
    },
  });

  useEffect(() => {
    needRefreshRef.current = needRefresh;
  }, [needRefresh]);

  const checkForUpdate = useCallback(
    async (options: CheckForUpdateOptions = {}): Promise<boolean> => {
      const { force = false, waitForInstall = false } = options;
      const now = Date.now();

      if (needRefreshRef.current || registrationRef.current?.waiting) {
        if (!needRefreshRef.current) {
          needRefreshRef.current = true;
          setNeedRefresh(true);
        }
        return true;
      }

      if (!force && !shouldCheckForUpdate(lastAutoCheckAtRef.current, now, MIN_AUTO_CHECK_GAP_MS)) {
        return false;
      }

      const registration = registrationRef.current;
      if (!registration) {
        return false;
      }

      lastAutoCheckAtRef.current = now;
      setIsChecking(true);
      try {
        const completed = await runWithTimeout(
          registration.update(),
          UPDATE_FETCH_TIMEOUT_MS,
        );
        if (!completed) {
          return Boolean(registration.waiting || needRefreshRef.current);
        }
        setLastCheckedAt(Date.now());

        if (registration.waiting) {
          needRefreshRef.current = true;
          setNeedRefresh(true);
          setBannerDismissed(false);
          return true;
        }

        if (waitForInstall && registration.installing) {
          const installed = await waitForWorkerInstalled(registration.installing);
          if (installed || registration.waiting) {
            needRefreshRef.current = true;
            setNeedRefresh(true);
            setBannerDismissed(false);
            return true;
          }
        }

        return needRefreshRef.current;
      } catch {
        // Offline or transient network error; stay quiet.
        return false;
      } finally {
        setIsChecking(false);
      }
    },
    [setNeedRefresh],
  );

  const applyUpdate = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (isApplyingRef.current) return;
      isApplyingRef.current = true;
      setIsApplying(true);
      pendingTargetPathRef.current = targetPath ?? null;

      // If another tab already switched the active SW (or no waiting worker
      // remains), go straight to the target URL / reload.
      if (controllerSwitchedRef.current || !registrationRef.current?.waiting) {
        performNavigation();
        return;
      }

      fallbackTimerRef.current = window.setTimeout(() => {
        performNavigation();
      }, APPLY_NAVIGATION_FALLBACK_MS);

      try {
        await updateServiceWorker(false);
      } catch {
        performNavigation();
      }
    },
    [performNavigation, updateServiceWorker],
  );

  // Register module-level bridge so ErrorBoundary and vite:preloadError can
  // coordinate with the active SW without needing React context.
  useEffect(() => {
    registerPWAUpdateBridge({
      hasWaitingUpdate: () =>
        needRefreshRef.current ||
        controllerSwitchedRef.current ||
        Boolean(registrationRef.current?.waiting),
      checkForUpdate,
      applyUpdate,
    });
    return () => {
      registerPWAUpdateBridge(null);
    };
  }, [applyUpdate, checkForUpdate]);

  // Background check cadence: periodic timer (for desktop tabs & 24/7 kiosks)
  // plus throttled checks on foregrounding and regaining connectivity.
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void checkForUpdate();
    }, UPDATE_CHECK_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkForUpdate();
      }
    };

    const onOnline = () => {
      void checkForUpdate();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, [checkForUpdate]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  const close = useCallback(() => {
    setOfflineReady(false);
    setNeedRefresh(false);
  }, [setNeedRefresh, setOfflineReady]);

  const value = useMemo<PWAUpdateContextValue>(
    () => ({
      offlineReady,
      needRefresh,
      bannerDismissed,
      isChecking,
      isApplying,
      lastCheckedAt,
      checkForUpdate,
      applyUpdate,
      dismissBanner,
      close,
    }),
    [
      offlineReady,
      needRefresh,
      bannerDismissed,
      isChecking,
      isApplying,
      lastCheckedAt,
      checkForUpdate,
      applyUpdate,
      dismissBanner,
      close,
    ],
  );

  return (
    <PWAUpdateContext.Provider value={value}>
      {children}
    </PWAUpdateContext.Provider>
  );
}

export function usePWAUpdate(): PWAUpdateContextValue {
  return useContext(PWAUpdateContext);
}
