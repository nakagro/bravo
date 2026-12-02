import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, CircleCheck, AlertCircle, RotateCcw } from "lucide-react";
import { errorMessage as describeError } from "@/lib/errors";
import { usePWAUpdate } from "@/hooks/usePWAUpdate";

type ResetStatus = "idle" | "resetting" | "success" | "error";
type CheckOutcome = "idle" | "up-to-date" | "available";

export function ForceUpdateButton() {
  const { needRefresh, isChecking, isApplying, checkForUpdate, applyUpdate } =
    usePWAUpdate();
  const [checkOutcome, setCheckOutcome] = useState<CheckOutcome>("idle");
  const [resetStatus, setResetStatus] = useState<ResetStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const handleCheckOrInstall = async () => {
    setErrorMessage("");
    if (needRefresh) {
      await applyUpdate();
      return;
    }

    setCheckOutcome("idle");
    const found = await checkForUpdate({ force: true, waitForInstall: true });
    setCheckOutcome(found ? "available" : "up-to-date");
  };

  const handleHardReset = async () => {
    setResetStatus("resetting");
    setErrorMessage("");

    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.unregister();
        }
        console.log("All service workers unregistered");
      }

      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames.map((cacheName) => caches.delete(cacheName)),
        );
        console.log("All caches cleared:", cacheNames);
      }

      setResetStatus("success");

      setTimeout(() => {
        window.location.reload();
      }, 600);
    } catch (error) {
      console.error("Cache reset failed:", error);
      setResetStatus("error");
      setErrorMessage(describeError(error, "Unknown error occurred"));
    }
  };

  const busy =
    isChecking ||
    isApplying ||
    resetStatus === "resetting" ||
    resetStatus === "success";

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          App Updates
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Updates download quietly in the background and install when you tap
          Refresh or the next time the app restarts. You can also check for or
          install an update right now.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => void handleCheckOrInstall()}
          disabled={busy}
          variant={needRefresh ? "default" : "outline"}
          className="flex items-center gap-2"
        >
          <RefreshCw
            className={`h-4 w-4 ${isChecking || isApplying ? "animate-spin" : ""}`}
          />
          {isApplying
            ? "Updating..."
            : needRefresh
              ? "Install Update"
              : isChecking
                ? "Checking..."
                : "Check for Updates"}
        </Button>

        {needRefresh && !isApplying && (
          <span className="text-sm text-sky-700 dark:text-sky-300">
            A new version is ready to install.
          </span>
        )}

        {!needRefresh && checkOutcome === "up-to-date" && !isChecking && (
          <span className="inline-flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
            <CircleCheck className="h-4 w-4" />
            You are on the latest version.
          </span>
        )}
      </div>

      <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
          Troubleshooting: if the app still behaves unexpectedly after updating,
          clear cached files and reload from scratch.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => void handleHardReset()}
            disabled={busy}
            variant={resetStatus === "error" ? "destructive" : "ghost"}
            size="sm"
            className="flex items-center gap-2 text-gray-600 dark:text-gray-300"
          >
            {resetStatus === "resetting" ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Clearing cache...
              </>
            ) : resetStatus === "success" ? (
              <>
                <CircleCheck className="h-3.5 w-3.5" />
                Reloading...
              </>
            ) : resetStatus === "error" ? (
              <>
                <AlertCircle className="h-3.5 w-3.5" />
                Retry Cache Reset
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Cache &amp; Reload
              </>
            )}
          </Button>

          {resetStatus === "success" && (
            <span className="text-xs text-green-600 dark:text-green-400">
              Cache cleared. Reloading...
            </span>
          )}
        </div>

        {resetStatus === "error" && errorMessage && (
          <p className="mt-2 text-sm text-red-600 dark:text-red-400">
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
