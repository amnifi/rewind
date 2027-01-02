"use client";

import { CheckIcon, DropletIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { saveDayLogAction } from "@/app/app/cycle/actions";
import { InlineError } from "@/components/app/inline-error";
import { Textarea } from "@/components/ui/textarea";
import {
  CYCLE_LIMITS,
  type CycleDayLog,
  type CyclePerson,
  FLOW_LEVELS,
  type FlowLevel,
  type IsoDate,
  MOODS,
  type Mood,
  SYMPTOMS,
  type Symptom,
} from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import {
  FLOW_LABELS,
  FLOW_STRENGTH,
  MOOD_LABELS,
  SYMPTOM_LABELS,
} from "./cycle-format";

const NOTES_DEBOUNCE_MS = 600;

type Draft = {
  flow: FlowLevel | null;
  symptoms: Symptom[];
  mood: Mood | null;
  notes: string;
};

function draftFromLog(log: CycleDayLog | null): Draft {
  return {
    flow: log?.flow ?? null,
    symptoms: log?.symptoms ?? [],
    mood: log?.mood ?? null,
    notes: log?.notes ?? "",
  };
}

/**
 * Daily log editor for flow, symptoms, mood and notes. Saves optimistically
 * on chip toggles and debounces notes without animating while the user types.
 * Renders static labels and plain note text when `readOnly` is true.
 * Shared by the Home "Today" card and the Calendar day sheet.
 */
export function DayLogEditor({
  date,
  initialLog,
  isFuture = false,
  readOnly = false,
  ownerId,
  onSaved,
  onFill = false,
  moodFirst = false,
}: {
  date: IsoDate;
  initialLog: CycleDayLog | null;
  /** Future days can't be logged by the server; disable editing cleanly. */
  isFuture?: boolean;
  /** View-only access: render selected chips as static labels and notes as text. */
  readOnly?: boolean;
  /** Shared cycle owner id when editing someone else's cycle; omitted for own data. */
  ownerId?: string;
  onSaved?: (log: CycleDayLog | null) => void;
  /** Sits on the grouped fill (`bg-muted`): idle chips turn white. */
  onFill?: boolean;
  moodFirst?: boolean;
}) {
  const idleChip = onFill
    ? "bg-background text-foreground hover:bg-background/70"
    : "bg-muted text-foreground hover:bg-foreground/8";
  const [draft, setDraft] = useState<Draft>(() => draftFromLog(initialLog));
  const [updatedBy, setUpdatedBy] = useState<CyclePerson | null>(
    () => initialLog?.updatedBy ?? null,
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  // One editor instance per owner and day: parents key it by both, so a save
  // (which hands back a new `initialLog`) never resets what's being typed.
  const dateRef = useRef(date);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedNotesRef = useRef(initialLog?.notes ?? "");
  const requestSeqRef = useRef(0);
  // Latest typed notes and callbacks, for the save on unmount below.
  const notesRef = useRef(initialLog?.notes ?? "");
  const ownerIdRef = useRef(ownerId);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    ownerIdRef.current = ownerId;
    onSavedRef.current = onSaved;
  });

  // Closing the sheet (Escape included) or moving to another day unmounts the
  // editor: send notes still waiting on the debounce instead of dropping them.
  useEffect(() => {
    return () => {
      if (!timerRef.current) return;
      clearTimeout(timerRef.current);
      timerRef.current = null;
      const notes = notesRef.current;
      if (notes === savedNotesRef.current) return;
      void saveDayLogAction(dateRef.current, { notes }, ownerIdRef.current)
        .then((result) => {
          if (!("error" in result)) onSavedRef.current?.(result.log);
        })
        .catch(() => {
          // The sheet is gone; there is nowhere left to show the error.
        });
    };
  }, []);

  if (readOnly) {
    const trimmedNotes = draft.notes.trim();
    const hasAnything =
      draft.flow !== null ||
      draft.symptoms.length > 0 ||
      draft.mood !== null ||
      trimmedNotes.length > 0;

    if (!hasAnything) {
      return (
        <p className="text-sm text-muted-foreground">
          Nothing logged for this day.
        </p>
      );
    }

    return (
      <div className="flex flex-col gap-5">
        {draft.flow ? (
          <div className="space-y-2">
            <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              Flow
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="hue-cycle inline-flex min-h-9 items-center gap-2 rounded-full bg-hue px-3.5 text-sm font-bold text-background">
                <span
                  aria-hidden="true"
                  className="flex shrink-0 items-center gap-0.5"
                >
                  <DropletIcon className="size-3.5 fill-background text-background" />
                  <span className="flex gap-0.5">
                    {Array.from(
                      { length: FLOW_STRENGTH[draft.flow] },
                      (_, i) => (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: static flow strength dots
                          key={i}
                          className="size-1 rounded-full bg-background"
                        />
                      ),
                    )}
                  </span>
                </span>
                <span>{FLOW_LABELS[draft.flow]}</span>
              </span>
            </div>
          </div>
        ) : null}

        {draft.symptoms.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              Symptoms
            </p>
            <ul className="flex flex-wrap gap-2">
              {draft.symptoms.map((symptom) => (
                <li
                  key={symptom}
                  className="hue-cycle inline-flex min-h-9 items-center gap-1.5 rounded-full bg-hue-soft px-3.5 text-sm font-bold text-hue"
                >
                  <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{SYMPTOM_LABELS[symptom]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {draft.mood ? (
          <div className="space-y-2">
            <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              Mood
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground">
                <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
                <span>{MOOD_LABELS[draft.mood]}</span>
              </span>
            </div>
          </div>
        ) : null}

        {trimmedNotes ? (
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              Notes
            </p>
            <p className="whitespace-pre-wrap text-sm/relaxed text-foreground">
              {draft.notes}
            </p>
          </div>
        ) : null}

        {updatedBy ? (
          <p className="text-xs font-medium text-muted-foreground">
            Edited by {updatedBy.name}
          </p>
        ) : null}
      </div>
    );
  }

  async function commitPatch(
    patch: Partial<Omit<CycleDayLog, "date">>,
    rollback?: () => void,
  ) {
    const targetDate = dateRef.current;
    const seq = ++requestSeqRef.current;
    setStatus("saving");
    setError(null);

    try {
      const result = await saveDayLogAction(targetDate, patch, ownerId);
      if (dateRef.current !== targetDate) return;
      if ("error" in result) {
        rollback?.();
        setStatus("idle");
        setError(result.error);
        return;
      }
      if (patch.notes !== undefined) {
        savedNotesRef.current = patch.notes;
      }
      setUpdatedBy(result.log?.updatedBy ?? null);
      if (seq === requestSeqRef.current) {
        setStatus("saved");
      }
      onSaved?.(result.log);
    } catch {
      if (dateRef.current !== targetDate) return;
      rollback?.();
      setStatus("idle");
      setError("Couldn't save your log. Check your connection and try again.");
    }
  }

  function toggleFlow(level: FlowLevel) {
    if (isFuture) return;
    const prev = draft.flow;
    const next = prev === level ? null : level;
    setDraft((current) => ({ ...current, flow: next }));
    void commitPatch({ flow: next }, () =>
      setDraft((current) => ({ ...current, flow: prev })),
    );
  }

  function toggleSymptom(symptom: Symptom) {
    if (isFuture) return;
    const prev = draft.symptoms;
    const next = prev.includes(symptom)
      ? prev.filter((item) => item !== symptom)
      : [...prev, symptom];
    setDraft((current) => ({ ...current, symptoms: next }));
    void commitPatch({ symptoms: next }, () =>
      setDraft((current) => ({ ...current, symptoms: prev })),
    );
  }

  function toggleMood(mood: Mood) {
    if (isFuture) return;
    const prev = draft.mood;
    const next = prev === mood ? null : mood;
    setDraft((current) => ({ ...current, mood: next }));
    void commitPatch({ mood: next }, () =>
      setDraft((current) => ({ ...current, mood: prev })),
    );
  }

  function handleNotesChange(value: string) {
    if (isFuture) return;
    setDraft((current) => ({ ...current, notes: value }));
    notesRef.current = value;
    setError(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (value !== savedNotesRef.current) {
        void commitPatch({ notes: value });
      }
    }, NOTES_DEBOUNCE_MS);
  }

  function handleNotesBlur() {
    if (isFuture) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (draft.notes !== savedNotesRef.current) {
      void commitPatch({ notes: draft.notes });
    }
  }

  const moodPicker = (
    <fieldset disabled={isFuture} className="min-w-0 space-y-2.5">
      <legend className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
        Mood
      </legend>
      <div className="flex flex-wrap gap-2">
        {MOODS.map((mood) => {
          const active = draft.mood === mood;
          return (
            <button
              key={mood}
              type="button"
              aria-pressed={active}
              disabled={isFuture}
              onClick={() => toggleMood(mood)}
              className={cn(
                "pressable inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                active
                  ? "bg-primary font-bold text-primary-foreground"
                  : idleChip,
              )}
            >
              {active ? (
                <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
              ) : null}
              <span>{MOOD_LABELS[mood]}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className="flex flex-col gap-5">
      {isFuture ? (
        <p className="rounded-xl border border-dashed px-3.5 py-2.5 text-sm text-muted-foreground">
          You can log flow, symptoms and notes once this day arrives.
        </p>
      ) : null}

      {moodFirst ? moodPicker : null}

      {/* Flow */}
      <fieldset disabled={isFuture} className="min-w-0 space-y-2.5">
        <legend className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
          Flow
        </legend>
        {/* Columns follow the editor's own width (container query), not the
            window's: the calendar day sheet is narrow even on a wide screen. */}
        <div className="@container">
          <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
            {FLOW_LEVELS.map((level) => {
              const active = draft.flow === level;
              const strength = FLOW_STRENGTH[level];
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={active}
                  disabled={isFuture}
                  onClick={() => toggleFlow(level)}
                  className={cn(
                    "pressable hue-cycle flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-full px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                    active
                      ? "bg-hue font-bold text-background"
                      : cn("font-semibold", idleChip),
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex shrink-0 items-center gap-0.5"
                  >
                    <DropletIcon
                      className={cn(
                        "size-3.5",
                        active
                          ? "fill-background text-background"
                          : "text-muted-foreground",
                      )}
                    />
                    <span className="flex gap-0.5">
                      {Array.from({ length: strength }, (_, i) => (
                        <span
                          // biome-ignore lint/suspicious/noArrayIndexKey: static flow strength dots
                          key={i}
                          className={cn(
                            "size-1 rounded-full",
                            active ? "bg-background" : "bg-muted-foreground/50",
                          )}
                        />
                      ))}
                    </span>
                  </span>
                  <span>{FLOW_LABELS[level]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>

      {/* Symptoms */}
      <fieldset disabled={isFuture} className="min-w-0 space-y-2.5">
        <legend className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
          Symptoms
        </legend>
        <div className="flex flex-wrap gap-2">
          {SYMPTOMS.map((symptom) => {
            const active = draft.symptoms.includes(symptom);
            return (
              <button
                key={symptom}
                type="button"
                aria-pressed={active}
                disabled={isFuture}
                onClick={() => toggleSymptom(symptom)}
                className={cn(
                  "pressable hue-cycle inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                  active ? "bg-hue-soft font-bold text-hue" : idleChip,
                )}
              >
                {active ? (
                  <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
                ) : null}
                <span>{SYMPTOM_LABELS[symptom]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {moodFirst ? null : moodPicker}

      {/* Notes */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`cycle-notes-${date}`}
            className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
          >
            Notes
          </label>
          <output
            aria-live="polite"
            className="text-xs font-semibold text-muted-foreground"
          >
            {status === "saving"
              ? "Saving…"
              : status === "saved"
                ? "Saved"
                : ""}
          </output>
        </div>
        <Textarea
          id={`cycle-notes-${date}`}
          name="cycle-day-notes"
          autoComplete="off"
          disabled={isFuture}
          maxLength={CYCLE_LIMITS.notesMax}
          rows={2}
          placeholder="Anything worth remembering about today…"
          value={draft.notes}
          onChange={(event) => handleNotesChange(event.target.value)}
          onBlur={handleNotesBlur}
        />
      </div>

      {updatedBy ? (
        <p className="text-xs font-medium text-muted-foreground">
          Edited by {updatedBy.name}
        </p>
      ) : null}

      <InlineError message={error} />
    </div>
  );
}
