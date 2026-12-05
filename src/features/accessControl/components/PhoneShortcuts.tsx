import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Copy, KeyRound, Smartphone, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ResponsiveModal } from "@/components/shared/ResponsiveModal";
import { Spinner } from "@/components/ui/spinner";
import { convexHttpBaseUrl } from "@/lib/convexHttpUrl";
import { formatDateTime } from "@/lib/dateFormat";
import { toastError } from "@/lib/errors";
import type { Site } from "../model";

interface PhoneShortcutsProps {
  open: boolean;
  onClose: () => void;
  sites: Site[];
}

function copy(text: string, what: string) {
  // No clipboard on an insecure origin (e.g. the LAN workshop over http).
  if (!navigator.clipboard) {
    toast.error(`Could not copy ${what.toLowerCase()}`);
    return;
  }
  navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`),
    () => toast.error(`Could not copy ${what.toLowerCase()}`),
  );
}

/**
 * A member's one-tap iOS Shortcuts for the station scenes their brigade has
 * switched on. The token is shown once when made; BRAVO keeps only its hash.
 */
export function PhoneShortcuts({ open, onClose, sites }: PhoneShortcutsProps) {
  const info = useQuery(api.accessShortcuts.getMyAccessShortcut);
  const generate = useMutation(api.accessShortcuts.generateAccessShortcutToken);
  const revoke = useMutation(api.accessShortcuts.revokeMyAccessShortcutToken);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const endpoint = `${convexHttpBaseUrl()}/api/shortcuts/access`;
  const scenes = sites.flatMap((site) =>
    site.scenes.filter((sc) => sc.enabled && sc.bridgeCanControl).map((sc) => ({ site, scene: sc })),
  );

  const makeToken = async () => {
    setBusy(true);
    try {
      setToken(await generate({}));
    } catch (err) {
      toastError(err, "Could not make a shortcut token");
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setToken(null);
    onClose();
  };

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={close}
        title="Phone shortcuts"
        drawerHeight="h-auto max-h-[90vh]"
        footer={
          <Button variant="outline" className="w-full sm:w-auto" onClick={close}>
            Done
          </Button>
        }
      >
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Run a station sequence with one tap from an iOS Shortcut, such as disarming the station and opening the
            gate. Anyone with your token can do the same, so keep it to your own phone.
          </p>

          {scenes.length === 0 ? (
            <EmptyState
              size="sm"
              icon={<Zap />}
              title="No shortcuts switched on"
              description="An administrator turns each station shortcut on in Remote control settings."
            />
          ) : (
            <div className="space-y-2">
              {scenes.map(({ site, scene }) => {
                const body = JSON.stringify({ site: site.id, scene: scene.id });
                return (
                  <div key={`${site.id}:${scene.id}`} className="space-y-2 rounded-xl border border-border px-3 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium">
                          {site.name.replace(/ Station$/, "")} · {scene.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {scene.steps.map((st) => st.targetName).join(" → ")}
                        </div>
                      </div>
                      {scene.blockedReason && (
                        <Badge tone="warning" className="shrink-0">
                          Unavailable
                        </Badge>
                      )}
                    </div>
                    {scene.blockedReason && <p className="text-xs text-muted-foreground">{scene.blockedReason}</p>}
                    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                      <span className="text-muted-foreground">site</span>
                      <code>{site.id}</code>
                      <span className="text-muted-foreground">scene</span>
                      <code>{scene.id}</code>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => copy(body, "Request body")}>
                      <Copy className="size-3.5" />
                      Copy as JSON
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-border px-3 py-3">
            <div className="flex items-center gap-2 font-medium">
              <KeyRound className="size-4" />
              Your token
            </div>
            {info === undefined ? (
              <Spinner className="size-5 text-muted-foreground" />
            ) : token ? (
              <>
                <p className="text-xs text-muted-foreground">Copy it now. BRAVO won't show it again.</p>
                <code className="block break-all rounded-md bg-muted px-2 py-1.5 text-xs">{token}</code>
                <Button size="sm" onClick={() => copy(`Bearer ${token}`, "Authorization header")}>
                  <Copy className="size-3.5" />
                  Copy header value
                </Button>
              </>
            ) : info?.hasToken ? (
              <p className="text-xs text-muted-foreground">
                Made {info.createdAt ? formatDateTime(info.createdAt) : ""}
                {info.lastUsedAt ? ` · last used ${formatDateTime(info.lastUsedAt)}` : " · not used yet"}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">No token yet.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={info?.hasToken ? "outline" : "default"}
                loading={busy}
                disabled={info === undefined}
                onClick={() => (info?.hasToken ? setConfirmReplace(true) : void makeToken().catch(() => {}))}
              >
                <KeyRound className="size-3.5" />
                {info?.hasToken ? "Replace token" : "Make token"}
              </Button>
              {info?.hasToken && (
                <Button size="sm" variant="ghost" onClick={() => setConfirmRevoke(true)}>
                  Turn off
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl bg-muted/50 px-3 py-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 font-medium text-foreground">
              <Smartphone className="size-4" />
              Setting up the Shortcut
            </div>
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Add <strong>Get Contents of URL</strong> with this URL:
                <button
                  type="button"
                  className="mt-1 block w-full break-all rounded-md bg-background px-2 py-1 text-left font-mono"
                  onClick={() => copy(endpoint, "URL")}
                >
                  {endpoint}
                </button>
              </li>
              <li>
                Method <strong>POST</strong>. Header <strong>Authorization</strong> = the header value above.
              </li>
              <li>
                Request Body <strong>JSON</strong>: add two Text fields, <code>site</code> and <code>scene</code>, with the
                values shown for the shortcut above.
              </li>
              <li>
                Add <strong>Get Dictionary Value</strong> for <code>message</code>, then <strong>Show Notification</strong>.
              </li>
            </ol>
          </div>
        </div>
      </ResponsiveModal>

      <ConfirmDialog
        open={confirmReplace}
        onOpenChange={setConfirmReplace}
        title="Replace your token?"
        description="Your current token stops working straight away, so every Shortcut on your phone needs the new one."
        confirmLabel="Replace"
        tone="destructive"
        onConfirm={makeToken}
      />

      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title="Turn off your phone shortcuts?"
        description="Your token stops working straight away. You can make a new one later."
        confirmLabel="Turn off"
        tone="destructive"
        onConfirm={async () => {
          try {
            await revoke({});
            setToken(null);
          } catch (err) {
            toastError(err, "Could not turn off shortcuts");
            throw err;
          }
        }}
      />
    </>
  );
}
