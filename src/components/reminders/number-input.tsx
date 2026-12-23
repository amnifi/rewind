"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

/**
 * A whole-number field that can be cleared and retyped: it keeps what is
 * typed as text, hands `onValueChange` only values inside `min` to `max`, and
 * on blur shows the last valid value again.
 */
export function NumberInput({
  value,
  min,
  max,
  onValueChange,
  onBlur,
  ...props
}: Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type" | "min" | "max"
> & {
  value: number;
  min: number;
  max: number;
  onValueChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  // A value changed from outside replaces what's typed, unless it's the same.
  if (value !== seen) {
    setSeen(value);
    if (Math.round(Number(text)) !== value) setText(String(value));
  }
  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = Math.round(Number(event.target.value));
        if (event.target.value.trim() && next >= min && next <= max) {
          onValueChange(next);
        }
      }}
      onBlur={(event) => {
        setText(String(value));
        onBlur?.(event);
      }}
    />
  );
}
