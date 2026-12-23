"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * A pick-one list drawn in the page, used instead of a native `<select>`
 * (whose list the browser draws on its own, outside the page in some, such
 * as the devtools phone view). 40px tall on phones, compact from `md`; `sm`
 * is the small one for dense rows. `name` sends the value with a form.
 */
export function ChoiceSelect<T extends string>({
  id,
  name,
  value,
  defaultValue,
  onChange,
  options,
  disabled,
  size = "default",
  className,
  "aria-label": label,
}: {
  id?: string;
  name?: string;
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  options: { value: T; label: string }[];
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <Select
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onChange?.(next as T);
      }}
      items={options}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        className={cn(
          "w-full min-w-0",
          size === "sm" ? "h-9! md:h-8!" : "h-10! text-base sm:text-sm md:h-9!",
          className,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="h-10 md:h-8"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
