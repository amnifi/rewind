"use client";

import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDateFormat } from "@/components/use-date-format";
import type { IsoDate } from "@/lib/cycle-types";
import { cn } from "@/lib/utils";
import { parseIsoDate, toIsoDate } from "./cycle-format";

/**
 * A date picker bound to `"YYYY-MM-DD"` ISO calendar dates, formatted with
 * the user's chosen day/month order. Enforces optional `minDate` / `maxDate`.
 */
export function IsoDatePicker({
  id,
  value,
  onChange,
  minDate,
  maxDate,
  referenceToday,
  placeholder = "Pick a day",
  className,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: {
  id?: string;
  value: IsoDate | null;
  onChange: (next: IsoDate) => void;
  minDate?: IsoDate;
  maxDate?: IsoDate;
  referenceToday?: IsoDate;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const f = useDateFormat();
  const [open, setOpen] = useState(false);

  const selectedDate = value ? parseIsoDate(value) : undefined;
  const defaultMonth =
    selectedDate ?? (referenceToday ? parseIsoDate(referenceToday) : undefined);

  const label = value
    ? format(
        parseIsoDate(value),
        `EEE, ${referenceToday && value.slice(0, 4) === referenceToday.slice(0, 4) ? f.dayMonth : f.dayMonthYear}`,
      )
    : placeholder;

  const disabledMatchers: Array<{ before: Date } | { after: Date }> = [];
  if (minDate) disabledMatchers.push({ before: parseIsoDate(minDate) });
  if (maxDate) disabledMatchers.push({ after: parseIsoDate(maxDate) });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-label={ariaLabel}
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedBy}
            className={cn(
              "h-10 min-w-0 w-full justify-start rounded-xl border-input text-base font-medium sm:text-sm [&_svg]:text-muted-foreground",
              !value && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <CalendarIcon data-icon="inline-start" aria-hidden="true" />
        <span className="truncate tabular-nums">{label}</span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto rounded-2xl p-0 max-md:items-center"
      >
        <Calendar
          mode="single"
          selected={selectedDate}
          defaultMonth={defaultMonth}
          disabled={disabledMatchers.length > 0 ? disabledMatchers : undefined}
          onSelect={(next) => {
            if (!next) return;
            onChange(toIsoDate(next));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
