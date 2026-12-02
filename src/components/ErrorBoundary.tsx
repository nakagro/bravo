import { Component, type ErrorInfo, type ReactNode } from "react";
import posthog from "posthog-js";
import { TriangleAlert, RefreshCw } from "lucide-react";
import {
  canAutoReload,
  getPWAUpdateBridge,
  isChunkLoadError,
  isLikelyVersionSkewError,
  markAutoReload,
  triggerGuardedUpdateReload,
} from "@/lib/pwaRecovery";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  componentStack: string | null;
  checkingUpdate: boolean;
  updating: boolean;
  reloading: boolean;
}

/**
 * Catches render errors so a crash in one component doesn't white-screen the
 * whole PWA. Before showing the diagnostic screen, it checks whether a newer
 * frontend build is waiting/deployed (for example after an instant Convex
 * deploy) and self-heals once (loop-guarded via sessionStorage).
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    error: null,
    componentStack: null,
    checkingUpdate: false,
    updating: false,
    reloading: false,
  };

  private unmounted = false;

  componentWillUnmount() {
    this.unmounted = true;
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    // Enter the calm "Checking for updates..." state on the very first error
    // frame so self-healing crashes never flash the red error screen.
    const canRecover =
      canAutoReload() && (getPWAUpdateBridge() !== null || isChunkLoadError(error));
    return { error, checkingUpdate: canRecover };
  }

  private reportToPostHog(error: Error, componentStack: string | null) {
    try {
      // React swallows boundary-caught errors in production, so PostHog's
      // window-level autocapture never sees them - report explicitly.
      posthog.captureException(error, {
        componentStack,
      });
    } catch {
      // PostHog unavailable - already logged to console
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught render error:", error, errorInfo);
    const componentStack = errorInfo.componentStack ?? null;

    const bridge = getPWAUpdateBridge();
    const canRecover = canAutoReload() && (bridge !== null || isChunkLoadError(error));

    if (!canRecover) {
      this.setState({ componentStack, checkingUpdate: false });
      this.reportToPostHog(error, componentStack);
      return;
    }

    this.setState({ componentStack, checkingUpdate: true });
    void this.attemptUpdateRecovery(error, componentStack);
  }

  private async attemptUpdateRecovery(error: Error, componentStack: string | null) {
    const bridge = getPWAUpdateBridge();

    try {
      if (bridge) {
        const hasUpdate =
          bridge.hasWaitingUpdate() ||
          (await bridge.checkForUpdate({ force: true, waitForInstall: true }));

        if (this.unmounted) return;

        if (hasUpdate && canAutoReload()) {
          markAutoReload();
          this.setState({ checkingUpdate: false, updating: true });
          await bridge.applyUpdate();
          return;
        }
      }

      if (isChunkLoadError(error) && triggerGuardedUpdateReload({ bridge })) {
        return;
      }
    } catch (recoveryError) {
      console.error("Update recovery check failed:", recoveryError);
    }

    if (this.unmounted) return;
    this.setState({ checkingUpdate: false, updating: false });
    this.reportToPostHog(error, componentStack);
  }

  handleReload = async () => {
    this.setState({ reloading: true });
    const bridge = getPWAUpdateBridge();
    if (bridge?.hasWaitingUpdate()) {
      await bridge.applyUpdate();
      return;
    }

    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.unregister();
        }
      }
      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
      }
    } catch (cleanupError) {
      // Cleanup is best-effort - still reload so the user isn't stuck
      console.error("Hard refresh cleanup failed:", cleanupError);
    }
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      const { error, componentStack, checkingUpdate, updating, reloading } = this.state;

      if (checkingUpdate || updating) {
        return (
          <div className="flex items-center justify-center min-h-[60vh] p-4 bg-gray-50 dark:bg-gray-900">
            <div className="max-w-sm w-full text-center space-y-3">
              <div className="flex justify-center">
                <div className="p-3 bg-sky-100 dark:bg-sky-900/30 rounded-full">
                  <RefreshCw className="h-7 w-7 text-sky-700 dark:text-sky-300 animate-spin" />
                </div>
              </div>
              <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
                {updating ? "Updating BRAVO..." : "Checking for updates..."}
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {updating
                  ? "Applying the latest version and reopening this page."
                  : "Seeing if a newer version of BRAVO is ready."}
              </p>
            </div>
          </div>
        );
      }

      const likelySkew = isLikelyVersionSkewError(error);
      // First few component frames are enough to locate the crash without
      // filling the screen.
      const stackPreview = componentStack
        ?.split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 5)
        .join("\n");

      return (
        <div className="flex items-center justify-center min-h-[60vh] p-4 bg-gray-50 dark:bg-gray-900">
          <div className="max-w-md w-full text-center space-y-4">
            <div className="flex justify-center">
              <div
                className={`p-3 rounded-full ${
                  likelySkew
                    ? "bg-amber-100 dark:bg-amber-900/20"
                    : "bg-red-100 dark:bg-red-900/20"
                }`}
              >
                <TriangleAlert
                  className={`h-8 w-8 ${
                    likelySkew
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-red-600 dark:text-red-400"
                  }`}
                />
              </div>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">
              {likelySkew ? "BRAVO needs a quick reload" : "Something went wrong"}
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {likelySkew
                ? "BRAVO may have just been updated. Reload the app to load the latest version - if it keeps happening, screenshot this page and send it to an admin."
                : "An unexpected error occurred. Reload the app to continue, if it keeps happening, screenshot this page and send it to an admin."}
            </p>
            <div className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 space-y-2 overflow-x-auto">
              <p className="text-xs font-semibold text-red-600 dark:text-red-400 break-words">
                {error.name}: {error.message}
              </p>
              {stackPreview && (
                <pre className="text-[11px] leading-4 text-gray-500 dark:text-gray-400 whitespace-pre-wrap break-words">
                  {stackPreview}
                </pre>
              )}
              <p className="text-[11px] text-gray-400 dark:text-gray-500">
                {new Date().toLocaleString()} · {window.location.pathname}
              </p>
            </div>
            <div className="flex justify-center">
              <button
                onClick={() => void this.handleReload()}
                disabled={reloading}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${reloading ? "animate-spin" : ""}`} />
                {reloading ? "Reloading..." : "Reload app"}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
