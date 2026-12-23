"use client";

import { FileJsonIcon, FileUpIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ChoiceSelect } from "@/components/app/choice-select";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import {
  SettingsCard,
  SettingsRow,
} from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { ImportPreview } from "@/lib/backup-data";

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString()} ${count === 1 ? one : many}`;

/** "12 revisions, 3 categories and 8 periods" for what a file holds. */
export function describeImport(preview: ImportPreview) {
  const parts = [
    preview.reminders ? plural(preview.reminders, "revision") : null,
    preview.categories
      ? plural(preview.categories, "category", "categories")
      : null,
    preview.periods ? plural(preview.periods, "period") : null,
    preview.days ? plural(preview.days, "logged day") : null,
    preview.cycleSettings ? "cycle settings" : null,
  ].filter((part): part is string => part !== null);
  if (parts.length < 2) return parts[0] ?? "nothing";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** A cycle the import can put cycle data into; `ownerId` null is the user's. */
export type ImportTarget = { ownerId: string | null; label: string };

const SELF = "self";

async function send(file: File, confirm: boolean, ownerId?: string | null) {
  const form = new FormData();
  form.set("file", file);
  if (confirm) form.set("confirm", "1");
  if (ownerId) form.set("owner", ownerId);
  const response = await fetch("/api/backup/import", {
    method: "POST",
    body: form,
  });
  const body = (await response.json().catch(() => null)) as {
    message?: string;
    preview?: ImportPreview;
    imported?: ImportPreview;
  } | null;
  if (!response.ok || !body) {
    return { error: body?.message ?? "Couldn't read that file. Try again." };
  }
  return body;
}

/**
 * Import from a file on this device: a Rewind backup (.zip or backup.json) or
 * a Cycle.json. The file is read first and what's in it shown before anything
 * changes.
 */
export function BackupImport({
  targets,
  initialOwnerId,
}: {
  /** Their own cycle (unless hidden), then cycles shared with edit access. */
  targets: ImportTarget[];
  initialOwnerId: string | null;
}) {
  const router = useRouter();
  const [ownerId, setOwnerId] = useState(initialOwnerId);
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{
    file: File;
    preview: ImportPreview;
  } | null>(null);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      const result = await send(file, false);
      if ("error" in result) setError(result.error ?? null);
      else if (result.preview) setPicked({ file, preview: result.preview });
    } catch {
      setError("Couldn't read that file. Try again.");
    } finally {
      setReading(false);
    }
  }

  const preview = picked?.preview;
  const hasCycle = Boolean(preview?.periods || preview?.days);
  const target = targets.find((t) => t.ownerId === ownerId) ?? null;
  const intoShared = hasCycle && target?.ownerId != null;
  return (
    <>
      <SettingsCard>
        <SettingsRow
          icon={FileJsonIcon}
          tone="indigo"
          title="Import from a file"
          description="A Rewind backup (.zip or backup.json), or a Cycle.json with your periods and logged days. You see what's in it before anything changes."
          error={error}
        >
          <input
            ref={input}
            type="file"
            accept=".json,.zip,application/json,application/zip"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleFile}
          />
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full sm:w-auto md:h-9"
            disabled={reading}
            onClick={() => input.current?.click()}
          >
            {reading ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <FileUpIcon data-icon="inline-start" />
            )}
            {reading ? "Reading…" : "Choose file"}
          </Button>
        </SettingsRow>
      </SettingsCard>
      <ConfirmDialog
        open={picked !== null}
        onOpenChange={(open) => {
          if (!open) setPicked(null);
        }}
        title="Import this file?"
        description={
          preview
            ? `${picked.file.name} has ${describeImport(preview)}. They're added to what's there; nothing is deleted. ${
                hasCycle && target
                  ? `Cycle data goes into ${target.ownerId ? target.label : "your own cycle"}. `
                  : ""
              }${
                intoShared && preview.cycleSettings
                  ? "Cycle settings in the file aren't used for someone else's cycle. "
                  : ""
              }${
                preview.kind === "backup"
                  ? "Revisions that are already here go back to how they are in the file. "
                  : ""
              }${
                preview.days
                  ? "Logged days in the file replace the same days here. "
                  : ""
              }${
                preview.periods
                  ? "A period that overlaps one you have is skipped."
                  : ""
              }`
            : ""
        }
        confirmLabel="Import"
        destructive={false}
        icon={FileUpIcon}
        onConfirm={async () => {
          if (!picked) return undefined;
          if (hasCycle && !target) {
            return "There's no cycle you can import cycle data into. Someone has to share theirs with you with edit access first.";
          }
          const result = await send(picked.file, true, target?.ownerId);
          if ("error" in result) return result.error;
          toast.success("Import finished");
          router.refresh();
          return undefined;
        }}
      >
        {hasCycle && targets.length > 1 ? (
          <ChoiceSelect
            aria-label="Import cycle data into"
            value={ownerId ?? SELF}
            onChange={(value) => setOwnerId(value === SELF ? null : value)}
            options={targets.map((t) => ({
              value: t.ownerId ?? SELF,
              label: t.label,
            }))}
          />
        ) : null}
      </ConfirmDialog>
    </>
  );
}
