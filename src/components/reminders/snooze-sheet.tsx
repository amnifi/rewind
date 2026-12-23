"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { addDays, addMinutes, set, startOfMinute } from "date-fns";
import {
  AlarmClockIcon,
  CheckIcon,
  FileTextIcon,
  StickyNoteIcon,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  setReminderDone,
  snoozeReminderUntil,
} from "@/app/app/reminders/actions";
import { failureText, InlineError } from "@/components/app/inline-error";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useDateFormat } from "@/components/use-date-format";
import { useNow } from "@/hooks/use-now";
import { notesLinkUrl } from "@/lib/notes-link";
import type { SnoozeTarget } from "@/lib/reminders";
import { cn } from "@/lib/utils";
import { DEFAULT_HOUR, formatDue, parseReminder } from "./parse";

const PHONE = "(max-width: 767px)";

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Phone or not; null on the server and while hydrating. The sheet opens on
 * load, so it waits for this rather than opening as a dialog first.
 */
function usePhone() {
  return useSyncExternalStore<boolean | null>(
    subscribePhone,
    () => window.matchMedia(PHONE).matches,
    () => null,
  );
}

/** Evening, for "This evening". */
const EVENING_HOUR = 18;

/** One-tap times from now: a little later, this evening, tomorrow, next week. */
function presetsOf(now: Date) {
  const from = startOfMinute(now);
  const at = (day: Date, hours: number) =>
    set(day, { hours, minutes: 0, seconds: 0, milliseconds: 0 });
  const presets = [
    { label: "15 minutes", at: addMinutes(from, 15) },
    { label: "1 hour", at: addMinutes(from, 60) },
    { label: "3 hours", at: addMinutes(from, 180) },
  ];
  // Only while it's still well before evening.
  if (now.getHours() < EVENING_HOUR - 1) {
    presets.push({ label: "This evening", at: at(now, EVENING_HOUR) });
  }
  presets.push({ label: "Tomorrow", at: at(addDays(now, 1), DEFAULT_HOUR) });
  // The coming Monday, at the usual hour.
  const monday = addDays(now, (8 - now.getDay()) % 7 || 7);
  presets.push({ label: "Next week", at: at(monday, DEFAULT_HOUR) });
  return presets;
}

/**
 * Snooze, check off or open one reminder: what a reminder notification's tap
 * opens (`?snooze=<row key>` on Reminders). Presets, or a typed time like
 * "fri 4pm". A drawer on phones, a dialog on desktop.
 */
export function SnoozeSheet({
  target,
  requested,
  notesUrl,
}: {
  /** The Notes origin, to open a note or doc in; null when unset. */
  notesUrl: string | null;
  /** The reminder from `?snooze=`; null when it's gone or done. */
  target: SnoozeTarget | null;
  /** `?snooze=` was set, whether or not it found a reminder. */
  requested: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const phone = usePhone();

  function close() {
    const params = new URLSearchParams(searchParams);
    params.delete("snooze");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  // A tap on an old notification: it was done or deleted since.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per tap
  useEffect(() => {
    if (!requested || target) return;
    toast.info("That revision is already done or deleted");
    close();
  }, [requested, target]);

  const open = target !== null && phone !== null;
  const onOpenChange = (next: boolean) => {
    if (!next) close();
  };
  const body = target ? (
    <SnoozeForm
      key={target.id}
      target={target}
      notesUrl={notesUrl}
      onDone={close}
    />
  ) : null;
  const description = "Pick when it comes back, or check it off.";

  if (phone) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerPrimitive.VirtualKeyboardProvider>
          <DrawerContent className="hue-reminders rounded-t-3xl">
            <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(--spacing(4),env(safe-area-inset-bottom))]">
              <div className="flex items-start gap-2.5">
                <SnoozeIcon />
                <div className="min-w-0">
                  <DrawerTitle className="truncate text-lg font-extrabold">
                    {target?.title ?? "Snooze"}
                  </DrawerTitle>
                  <DrawerDescription>{description}</DrawerDescription>
                </div>
              </div>
              {body}
            </div>
          </DrawerContent>
        </DrawerPrimitive.VirtualKeyboardProvider>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="hue-reminders gap-5 sm:max-w-md">
        <div className="flex items-start gap-2.5">
          <SnoozeIcon />
          <div className="min-w-0">
            <DialogTitle className="truncate text-lg font-extrabold">
              {target?.title ?? "Snooze"}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </div>
        </div>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function SnoozeForm({
  target,
  notesUrl,
  onDone,
}: {
  target: SnoozeTarget;
  notesUrl: string | null;
  onDone: () => void;
}) {
  const f = useDateFormat();
  const now = useNow();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const typed = now && text.trim() ? parseReminder(text, now).dueAt : null;
  const typedPast = typed !== null && now !== null && typed <= now;

  function snooze(at: Date, current: Date) {
    setError(null);
    startTransition(async () => {
      try {
        const ok = await snoozeReminderUntil(target.id, at.toISOString());
        if (!ok) {
          toast.info("That revision is already done or deleted");
        } else {
          toast.success("Snoozed", {
            description: `Back ${formatDue(at, current, f)}.`,
          });
        }
      } catch (error) {
        setError(failureText("Couldn't snooze the revision", error));
        return;
      }
      onDone();
    });
  }

  function markDone() {
    setError(null);
    startTransition(async () => {
      try {
        const id = await setReminderDone(target.id, true);
        if (id) toast.success("Done", { description: target.title });
        else toast.info("That revision is already done or deleted");
      } catch (error) {
        setError(failureText("Couldn't check off the revision", error));
        return;
      }
      onDone();
    });
  }

  function submitTyped(event: FormEvent) {
    event.preventDefault();
    if (!now) return;
    const problem = !text.trim()
      ? "Type a time first, like “fri 4pm”."
      : !typed
        ? "Couldn't read a time from that."
        : typedPast
          ? "That time has gone by. Pick a later one."
          : null;
    if (problem || !typed) {
      setError(problem);
      document.getElementById("snooze-when")?.focus();
      return;
    }
    snooze(typed, now);
  }

  const noteHref = target.noteId
    ? notesLinkUrl(notesUrl, "note", target.noteId)
    : null;
  const docHref = target.docId
    ? notesLinkUrl(notesUrl, "doc", target.docId)
    : null;
  const link = noteHref
    ? { href: noteHref, label: "Open note", Icon: StickyNoteIcon }
    : docHref
      ? { href: docHref, label: "Open doc", Icon: FileTextIcon }
      : null;

  return (
    <div className="flex flex-col gap-5">
      {target.dueAt && now ? (
        <p className="-mt-2 text-sm text-muted-foreground tabular-nums">
          Due {formatDue(new Date(target.dueAt), now, f)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {now
          ? presetsOf(now).map((preset) => (
              <PresetButton
                key={preset.label}
                label={preset.label}
                hint={formatDue(preset.at, now, f)}
                disabled={pending}
                onClick={() => snooze(preset.at, now)}
              />
            ))
          : null}
      </div>
      <form onSubmit={submitTyped} className="flex flex-col gap-2">
        <Label htmlFor="snooze-when">Or type a time</Label>
        <div className="flex items-center gap-2">
          <Input
            id="snooze-when"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            name="when"
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            placeholder="Like “fri 4pm” or “in 2 days”…"
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? "snooze-when-hint snooze-error" : "snooze-when-hint"
            }
            className="h-10 flex-1 text-base sm:text-sm"
          />
          <Button type="submit" className="h-10" disabled={pending}>
            Snooze
          </Button>
        </div>
        <p
          id="snooze-when-hint"
          aria-live="polite"
          className={cn(
            "min-h-4 text-xs tabular-nums",
            typedPast ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {typed && now
            ? typedPast
              ? "That time has gone by."
              : `Back ${formatDue(typed, now, f)}`
            : text.trim()
              ? "Couldn't read a time from that."
              : null}
        </p>
      </form>
      <div id="snooze-error">
        <InlineError message={error} />
      </div>
      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-between">
        {link ? (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "ghost" }), "max-sm:h-10")}
          >
            <link.Icon data-icon="inline-start" />
            {link.label}
          </a>
        ) : (
          <span />
        )}
        <Button
          type="button"
          variant="outline"
          className="max-sm:h-10"
          disabled={pending}
          onClick={markDone}
        >
          <CheckIcon data-icon="inline-start" />
          Mark done
        </Button>
      </div>
    </div>
  );
}

function PresetButton({
  label,
  hint,
  disabled,
  onClick,
}: {
  label: string;
  hint: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl border bg-background px-3 py-2 text-left outline-none transition-colors hover:bg-hue-soft focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
    >
      <span className="text-sm font-bold">{label}</span>
      <span className="truncate text-xs text-muted-foreground">{hint}</span>
    </button>
  );
}

/** The section's duotone alarm clock beside the title. */
function SnoozeIcon() {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 -rotate-3 place-items-center rounded-xl bg-hue-soft text-hue ring-1 ring-hue ring-inset [&_svg]:size-4.5 [&_svg]:fill-hue-soft"
    >
      <AlarmClockIcon />
    </span>
  );
}
