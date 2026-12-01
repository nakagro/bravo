import { RefreshCw, X } from "lucide-react";
import { usePWAUpdate } from "@/hooks/usePWAUpdate";

/**
 * Slim, non-blocking strip rendered beneath the sticky app header when a new
 * service worker is waiting. Never auto-reloads: the member can tap Refresh
 * whenever ready, dismiss it for this session, or just switch modules in the
 * menu to upgrade seamlessly.
 */
export function PWAUpdateNotification() {
  const { needRefresh, bannerDismissed, isApplying, applyUpdate, dismissBanner } =
    usePWAUpdate();

  if (!needRefresh || bannerDismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-sky-50 dark:bg-sky-950/70 border-b border-sky-200 dark:border-sky-800/70 text-sky-950 dark:text-sky-100"
    >
      <div className="px-4 py-1.5 flex items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2 min-w-0">
          <RefreshCw
            className={`h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-300 ${
              isApplying ? "animate-spin" : ""
            }`}
          />
          <span className="truncate">
            {isApplying ? "Updating BRAVO..." : "A new version of BRAVO is ready."}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void applyUpdate()}
            disabled={isApplying}
            className="px-2.5 py-1 rounded-md text-xs font-medium bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors disabled:opacity-60"
          >
            {isApplying ? "Updating..." : "Refresh"}
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            disabled={isApplying}
            aria-label="Dismiss update notice"
            className="p-1 rounded-md text-sky-700 dark:text-sky-300 hover:bg-sky-200/60 dark:hover:bg-sky-800/60 transition-colors disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
