"use client";

import { format, isSameYear, set } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { parseTimeValue, TimePicker } from "@/components/reui/time-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDateFormat } from "@/components/use-date-format";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

/** A day from a calendar, written in the viewer's date format. */
export function DatePicker({
  id,
  value,
  onChange,
  className,
  "aria-label": label,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: Date;
  /** The picked day, at `value`'s time of day. */
  onChange: (next: Date) => void;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const f = useDateFormat();
  const [open, setOpen] = useState(false);
  // The clock is the browser's; the server (and hydration) show the year.
  const now = useNow();
  const day = format(
    value,
    `EEE, ${now && isSameYear(value, now) ? f.dayMonth : f.dayMonthYear}`,
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-label={label}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className={cn(
              "h-10 min-w-0 flex-1 justify-start rounded-xl border-input text-base font-medium sm:text-sm [&_svg]:text-muted-foreground",
              className,
            )}
          />
        }
      >
        <CalendarIcon data-icon="inline-start" />
        {day}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto rounded-2xl p-0 max-md:items-center"
      >
        <Calendar
          mode="single"
          selected={value}
          defaultMonth={value}
          onSelect={(next) => {
            if (!next) return;
            onChange(
              set(value, {
                year: next.getFullYear(),
                month: next.getMonth(),
                date: next.getDate(),
              }),
            );
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** A time from reui's time picker, in the viewer's 12 or 24 hours. */
export function TimeField({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: Date;
  onChange: (next: Date) => void;
  className?: string;
}) {
  const f = useDateFormat();
  return (
    <TimePicker
      id={id}
      aria-label="Time"
      hourCycle={f.hour12 ? 12 : 24}
      value={format(value, "HH:mm")}
      onValueChange={(next) => {
        const time = parseTimeValue(next);
        if (time) {
          onChange(set(value, { hours: time.hour, minutes: time.minute }));
        }
      }}
      className={cn("h-10 rounded-xl text-base sm:text-sm", className)}
    />
  );
}

/**
 * A day from a calendar and a time from reui's time picker, written in the
 * viewer's date and time format (12 or 24 hours) instead of the browser's own.
 */
export function DateTimePicker({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: Date;
  onChange: (next: Date) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <DatePicker id={id} value={value} onChange={onChange} />
      <TimeField value={value} onChange={onChange} className="w-32 shrink-0" />
    </div>
  );
}
