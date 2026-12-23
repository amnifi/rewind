"use client";

import { getToolName, isToolUIPart, type UIMessage } from "ai";
import {
  CircleCheckIcon,
  CircleDotIcon,
  CircleIcon,
  ListChecksIcon,
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { PLAN_TOOL } from "@/lib/assistant-tool-names";
import { cn } from "@/lib/utils";

export type PlanPart = Extract<
  UIMessage["parts"][number],
  { toolCallId: string }
>;

type StepStatus = "pending" | "in_progress" | "done";
type Step = { text: string; status: StepStatus };

export function isPlanPart(part: UIMessage["parts"][number]): part is PlanPart {
  return isToolUIPart(part) && getToolName(part) === PLAN_TOOL;
}

/** The plan's title and steps, as far as they've streamed in. */
function readPlan(part: PlanPart) {
  const input = ("input" in part ? part.input : undefined) as
    | { title?: unknown; steps?: unknown }
    | undefined;
  const steps: Step[] = Array.isArray(input?.steps)
    ? input.steps.flatMap((step) => {
        if (!step || typeof step !== "object") return [];
        const { text, status } = step as { text?: unknown; status?: unknown };
        if (typeof text !== "string" || !text.trim()) return [];
        return [
          {
            text: text.trim(),
            status:
              status === "done" || status === "in_progress"
                ? status
                : "pending",
          },
        ];
      })
    : [];
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  return { title: title || "Plan", steps };
}

const STEP_ICON = {
  done: CircleCheckIcon,
  in_progress: CircleDotIcon,
  pending: CircleIcon,
} as const;

/**
 * The checklist the assistant keeps with update_plan while it works through
 * a request; open while it runs. `settled`: the reply has stopped.
 */
export function PlanCard({
  part,
  settled,
}: {
  part: PlanPart;
  settled: boolean;
}) {
  const { title, steps } = readPlan(part);
  if (steps.length === 0) return null;
  const done = steps.filter((step) => step.status === "done").length;
  const finished = done === steps.length;
  const running = !settled && !finished;

  return (
    <div className="flex animate-rise flex-col gap-3 rounded-3xl bg-muted p-4">
      <Trace>
        <TraceCollapsible defaultOpen>
          <TraceCollapsibleTrigger className="min-h-10 md:min-h-0">
            <TraceLine status={running ? "running" : undefined}>
              <TraceIcon
                className={cn(
                  "size-7 rounded-lg [&_svg]:size-3.5",
                  finished
                    ? "bg-success/12 text-success"
                    : "bg-assistant/12 text-assistant",
                )}
              >
                <ListChecksIcon />
              </TraceIcon>
              <TraceTitle className="font-bold text-foreground">
                {title}
              </TraceTitle>
              <TraceDescription className="font-semibold tabular-nums">
                {done} of {steps.length} done
              </TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="ml-[calc(--spacing(3.5)-1px)]">
            <Trace>
              {steps.map((step, index) => {
                const Icon = STEP_ICON[step.status];
                return (
                  <TraceLine
                    // biome-ignore lint/suspicious/noArrayIndexKey: steps are rewritten in place
                    key={index}
                    status={
                      step.status === "pending"
                        ? "pending"
                        : step.status === "in_progress" && !settled
                          ? "running"
                          : undefined
                    }
                  >
                    <TraceIcon
                      className={cn(
                        step.status === "done" && "text-success",
                        step.status === "in_progress" && "text-info",
                      )}
                    >
                      <Icon />
                    </TraceIcon>
                    <TraceTitle
                      className={cn(
                        "whitespace-normal",
                        step.status === "done" &&
                          "text-muted-foreground line-through decoration-muted-foreground/40",
                        step.status === "in_progress" && "text-foreground",
                      )}
                    >
                      {step.text}
                    </TraceTitle>
                  </TraceLine>
                );
              })}
            </Trace>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
      <Progress
        value={Math.round((done / steps.length) * 100)}
        aria-label={`${done} of ${steps.length} steps done`}
        className="[&_[data-slot=progress-track]]:bg-foreground/8 [&_[data-slot=progress-indicator]]:bg-success [&_[data-slot=progress-indicator]]:duration-(--motion-base)"
      />
    </div>
  );
}
