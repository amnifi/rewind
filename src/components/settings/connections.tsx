"use client";

import { BotIcon, CopyIcon, PlugIcon, UnplugIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import {
  disconnectAppAction,
  revokeAgentAction,
} from "@/app/app/(settings)/settings/account/connection-actions";
import { Ago } from "@/components/ago";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { StatusPill } from "@/components/brand/primitives";
import {
  SettingsRowIcon,
  settingsListClass,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ConnectedAgent, ConnectedApp } from "@/lib/connections";

type Row = {
  kind: "app" | "agent";
  id: string;
  name: string;
  detail: ReactNode;
  pending: boolean;
};

/**
 * MCP apps and Agent Auth agents with access to the account, each with a
 * button to cut it off. Shows the MCP address when there are none yet.
 */
export function Connections({
  apps,
  agents,
  mcpUrl,
}: {
  apps: ConnectedApp[];
  agents: ConnectedAgent[];
  mcpUrl: string;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Row | null>(null);

  const rows: Row[] = [
    ...apps.map((app) => ({
      kind: "app" as const,
      id: app.id,
      name: app.name,
      detail: (
        <>
          MCP app ·{" "}
          {app.scopes.includes("mcp:write") ? "read and write" : "read only"} ·
          connected <Ago iso={app.connectedAt} />
        </>
      ),
      pending: false,
    })),
    ...agents.map((agent) => ({
      kind: "agent" as const,
      id: agent.id,
      name: agent.name,
      detail: (
        <>
          Agent{agent.hostName ? ` on ${agent.hostName}` : ""} ·{" "}
          {agent.lastUsedAt ? (
            <>
              used <Ago iso={agent.lastUsedAt} />
            </>
          ) : (
            <>
              added <Ago iso={agent.connectedAt} />
            </>
          )}
        </>
      ),
      pending: agent.status !== "active",
    })),
  ];

  /** Returns the error for the dialog to show, or nothing once done. */
  async function revoke(row: Row) {
    const result =
      row.kind === "app"
        ? await disconnectAppAction(row.id)
        : await revokeAgentAction(row.id);
    if ("error" in result) return result.error;
    toast.success(`Disconnected ${row.name}`);
    router.refresh();
    return undefined;
  }

  return (
    <>
      <ul className={settingsListClass}>
        {rows.map((row) => (
          <li
            key={`${row.kind}-${row.id}`}
            className="flex min-h-13 items-center gap-3 px-4 py-2.5"
          >
            <SettingsRowIcon
              icon={row.kind === "app" ? PlugIcon : BotIcon}
              tone={row.kind === "app" ? "indigo" : "violet"}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-[0.9375rem] font-semibold">
                  {row.name}
                </p>
                {row.pending ? (
                  <StatusPill tone="warning" dot>
                    Not active
                  </StatusPill>
                ) : null}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {row.detail}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
              aria-label={`Disconnect ${row.name}`}
              onClick={() => setConfirm(row)}
            >
              <UnplugIcon />
            </Button>
          </li>
        ))}
        <li className="flex flex-col gap-1.5 px-4 py-3 text-[0.8125rem] text-muted-foreground">
          <span>
            {rows.length
              ? "Add another MCP client with this address:"
              : "Nothing is connected yet. Add Rewind to an MCP client (Claude, Cursor, VS Code) with this address:"}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <code
              translate="no"
              className="min-w-0 rounded-lg bg-background px-2 py-1.5 font-semibold break-all text-foreground select-all"
            >
              {mcpUrl}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 md:h-8"
              onClick={() => void toast.copied(mcpUrl, "Address copied")}
            >
              <CopyIcon />
              Copy
            </Button>
          </div>
        </li>
      </ul>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={`Disconnect ${confirm?.name ?? ""}?`}
        description={
          confirm?.kind === "app"
            ? "It loses access within the hour and has to ask again to reconnect."
            : "It loses access straight away and has to ask again to reconnect."
        }
        confirmLabel="Disconnect"
        onConfirm={async () => (confirm ? revoke(confirm) : undefined)}
      />
    </>
  );
}
