import { errorMessage } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/** What went wrong, in one line: "Couldn't save the setting. Server offline." */
export function failureText(title: string, error?: unknown) {
  const reason = errorMessage(error);
  return reason ? `${title}. ${reason}` : `${title}. Try again.`;
}

/** An error beside the control that caused it. */
export function InlineError({
  message,
  className,
}: {
  message: string | null | undefined;
  className?: string;
}) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "text-sm wrap-anywhere text-pretty text-destructive",
        className,
      )}
    >
      {message}
    </p>
  );
}
