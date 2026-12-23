"use client";

import { CircleAlertIcon, EyeIcon, EyeOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

export function AuthHeader({
  eyebrow,
  title,
  description,
}: {
  /** Small coloured label above the title, with a lime spark. */
  eyebrow?: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-8 animate-rise space-y-2.5">
      {eyebrow ? (
        <p className="flex items-center gap-2 text-xs font-extrabold tracking-wide text-primary uppercase">
          <svg
            viewBox="-16 -16 32 32"
            aria-hidden="true"
            className="size-3.5 animate-pop fill-lime stroke-lime-foreground/35"
          >
            <path d="M0-16C2-6 6-2 16 0 6 2 2 6 0 16-2 6-6 2-16 0-6-2-2-6 0-16Z" />
          </svg>
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-[2rem]/tight font-black tracking-tight text-balance text-foreground sm:text-[2.5rem]/[1.1]">
        {title}
      </h1>
      <p className="text-[0.9375rem]/relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

/** Form-level error: white card, red hairline and icon, gentle pop-in. */
export function AuthError({
  message,
  id,
  reveal,
}: {
  message: string | null;
  id?: string;
  /** Scroll the error into view when it appears, for errors far from the submit button. */
  reveal?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!reveal || !message) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    ref.current?.scrollIntoView({
      block: "nearest",
      behavior: reduced ? "auto" : "smooth",
    });
  }, [reveal, message]);
  if (!message) return null;
  return (
    <Alert
      ref={ref}
      id={id}
      variant="destructive"
      className="animate-pop rounded-xl border-destructive/40 bg-card px-3 py-2.5 text-foreground *:data-[slot=alert-description]:text-foreground"
    >
      <CircleAlertIcon className="text-destructive" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function PasswordInput(
  props: Omit<React.ComponentProps<typeof InputGroupInput>, "type">,
) {
  const [visible, setVisible] = useState(false);

  return (
    <InputGroup className="h-11 bg-background">
      <InputGroupInput type={visible ? "text" : "password"} {...props} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-sm"
          className="size-10 rounded-full sm:size-8"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
