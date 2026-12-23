"use client";

import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { CheckIcon, CircleHelpIcon, TimerIcon, XIcon } from "lucide-react";
import {
  type FormEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { stopAssistantQuestions } from "@/app/app/assistant-actions";
import { IconTile } from "@/components/brand/primitives";
import { Button } from "@/components/ui/button";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire";
import {
  type AskToolInput,
  type AskToolOutput,
  askToolInput,
  isQuiz,
  isRight,
} from "@/lib/assistant-ask-tool";
import { ASK_TOOL } from "@/lib/assistant-tool-names";
import { cn } from "@/lib/utils";
import { useAssistant } from "./assistant-provider";
import {
  clearQuiz,
  emptyQuiz,
  loadQuiz,
  type QuizState,
  saveQuiz,
} from "./quiz-state";

/** How long a timed question's answer stays up before the next one. */
const ADVANCE_MS = 4000;

export type QuestionPart = Extract<
  UIMessage["parts"][number],
  { toolCallId: string }
>;

export function isQuestionPart(
  part: UIMessage["parts"][number],
): part is QuestionPart {
  return isToolUIPart(part) && getToolName(part) === ASK_TOOL;
}

/** Ends the reply at its open questions; the chat waits for the user. */
export function stopQuestions(
  chat: ReturnType<typeof useAssistant>["chat"],
  chatId: string | null,
  parts: QuestionPart[],
) {
  for (const part of parts) {
    clearQuiz(part.toolCallId);
    chat.addToolOutput({
      tool: ASK_TOOL,
      toolCallId: part.toolCallId,
      output: { stopped: true } satisfies AskToolOutput,
    });
  }
  // No reply follows to save the chat, so save the stop itself.
  if (chatId) {
    void stopAssistantQuestions(
      chatId,
      parts.map((part) => part.toolCallId),
    ).catch(() => {});
  }
}

/** Questions in the last reply still waiting for an answer. */
export function pendingQuestions(messages: UIMessage[]) {
  const last = messages[messages.length - 1];
  if (last?.role !== "assistant") return [];
  return last.parts.filter(
    (part): part is QuestionPart =>
      isQuestionPart(part) && part.state === "input-available",
  );
}

/**
 * Multiple-choice questions from the assistant (ask_user). Answering, or
 * dismissing, sends the result back and the reply carries on. Quiz
 * questions (a choice marked right) show right or wrong as soon as the user
 * picks, with the right answer and why.
 */
export function QuestionCard({ part }: { part: QuestionPart }) {
  const parsed = askToolInput.safeParse(part.input);
  if (!parsed.success) return null;
  const { questions } = parsed.data;
  if (part.state === "output-available") {
    return (
      <Answered questions={questions} output={part.output as AskToolOutput} />
    );
  }
  if (part.state !== "input-available") return null;
  return <OpenQuestions toolCallId={part.toolCallId} questions={questions} />;
}

type Question = AskToolInput["questions"][number];

function OpenQuestions({
  toolCallId,
  questions,
}: {
  toolCallId: string;
  questions: Question[];
}) {
  const { chat } = useAssistant();
  const formRef = useRef<HTMLFormElement>(null);
  // Picks (locked once revealed), timers and the question on screen, kept
  // in the browser so reopening the chat carries on where it was.
  const [quiz, setQuiz] = useState(() => loadQuiz(toolCallId));
  const { picks, revealed, timedOut, deadlines, active, advanceAt } = quiz;
  const update = (patch: Partial<QuizState>) =>
    setQuiz((prev) => ({ ...prev, ...patch }));
  // The clock, read in effects only; null until the first tick.
  const [now, setNow] = useState<number | null>(null);

  // Answered: nothing more to keep, even from a last update on the way out.
  const done = useRef(false);
  useEffect(() => {
    if (!done.current && quiz !== emptyQuiz) saveQuiz(toolCallId, quiz);
  }, [quiz, toolCallId]);

  const answer = (output: AskToolOutput) => {
    done.current = true;
    clearQuiz(toolCallId);
    chat.addToolOutput({ tool: ASK_TOOL, toolCallId, output });
  };

  /** Shows a question's answer; a timed one then moves on by itself. */
  const reveal = (
    index: number,
    patch: Partial<QuizState> = {},
    at: number = Date.now(),
  ) =>
    setQuiz((prev) => ({
      ...prev,
      ...patch,
      revealed: { ...prev.revealed, [index]: true },
      advanceAt:
        questions[index]?.timeLimit !== undefined && index === prev.active
          ? at + ADVANCE_MS
          : prev.advanceAt,
    }));

  const pick = (index: number, item: Question, label: string) => {
    if (revealed[index]) return;
    const current = picks[index] ?? [];
    if (!item.multiple) {
      reveal(index, { picks: { ...picks, [index]: [label] } });
      return;
    }
    update({
      picks: {
        ...picks,
        [index]: current.includes(label)
          ? current.filter((value) => value !== label)
          : [...current, label],
      },
    });
  };

  const send = (form: HTMLFormElement) => {
    const data = new FormData(form);
    answer({
      answers: questions.map((item, index) => {
        const quizItem = isQuiz(item);
        const picked = (
          quizItem
            ? (picks[index] ?? [])
            : data.getAll(`q${index}`).map((value) => String(value).trim())
        ).filter(Boolean);
        const skipped = picked.length === 0;
        const late = Boolean(timedOut[index]);
        return {
          question: item.question,
          answer: picked,
          skipped,
          ...(quizItem && (!skipped || late)
            ? { correct: !skipped && !late && isRight(item, picked) }
            : {}),
          ...(late ? { timedOut: true } : {}),
        };
      }),
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(event.currentTarget);
  };

  const activeItem = questions[active];
  const timedActive =
    activeItem !== undefined &&
    isQuiz(activeItem) &&
    activeItem.timeLimit !== undefined &&
    !revealed[active];
  const clockOn = timedActive || advanceAt !== undefined;

  // Starts the shown question's timer, runs it out, and moves on once its
  // answer has been up for a moment (sending after the last question).
  const tick = useEffectEvent(() => {
    const at = Date.now();
    setNow(at);
    if (timedActive && activeItem?.timeLimit !== undefined) {
      const deadline = deadlines[active];
      if (deadline === undefined) {
        update({
          deadlines: {
            ...deadlines,
            [active]: at + activeItem.timeLimit * 1000,
          },
        });
      } else if (at >= deadline) {
        reveal(active, { timedOut: { ...timedOut, [active]: true } }, at);
      }
      return;
    }
    if (advanceAt === undefined || at < advanceAt) return;
    update({ advanceAt: undefined });
    if (active < questions.length - 1) update({ active: active + 1 });
    else if (formRef.current) send(formRef.current);
  });
  useEffect(() => {
    if (!clockOn) return;
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [clockOn]);

  const secondsTo = (at: number | undefined, fallback: number) =>
    at === undefined || now === null
      ? fallback
      : Math.max(0, Math.ceil((at - now) / 1000));

  const quizOnly = questions.every(isQuiz);

  return (
    <section
      aria-label="A question from the assistant"
      className="flex animate-rise flex-col gap-3 rounded-3xl bg-muted p-4 ring-2 ring-primary/30 ring-inset sm:p-5"
    >
      <div className="flex items-center gap-2.5">
        <IconTile icon={CircleHelpIcon} tone="brand" size="xs" />
        <span className="text-xs font-extrabold tracking-wide text-primary uppercase tabular-nums">
          {quizOnly
            ? "Quiz"
            : questions.length > 1
              ? `${questions.length} questions`
              : "A question for you"}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="ml-auto text-muted-foreground max-sm:h-10"
          onClick={() => answer({ dismissed: true })}
        >
          Not now
        </Button>
      </div>
      <Questionnaire
        ref={formRef}
        item={`q${active}`}
        onItemChange={(name) =>
          update({ active: Number(name.slice(1)), advanceAt: undefined })
        }
        onSubmit={submit}
      >
        {questions.length > 1 ? <QuestionnaireProgress /> : null}
        {questions.map((item, index) => {
          const quiz = isQuiz(item);
          const picked = picks[index] ?? [];
          const shown = quiz && revealed[index];
          const late = Boolean(timedOut[index]);
          const limit = quiz ? item.timeLimit : undefined;
          const remaining = secondsTo(deadlines[index], limit ?? 0);
          const next =
            index === active && advanceAt !== undefined
              ? secondsTo(advanceAt, ADVANCE_MS / 1000)
              : null;
          return (
            <QuestionnaireItem
              // biome-ignore lint/suspicious/noArrayIndexKey: questions are fixed once asked
              key={index}
              name={`q${index}`}
              multiple={item.multiple}
              // Skipped before checking: the ticks don't count. A revealed
              // answer stands.
              onStatusChange={(status) => {
                if (status !== "skipped" || !quiz || revealed[index]) return;
                setQuiz((prev) => ({
                  ...prev,
                  picks: { ...prev.picks, [index]: [] },
                }));
              }}
            >
              <QuestionnaireTitle>{item.question}</QuestionnaireTitle>
              {item.description ? (
                <QuestionnaireDescription>
                  {item.description}
                </QuestionnaireDescription>
              ) : null}
              {limit !== undefined && !shown ? (
                <Countdown seconds={remaining} total={limit} />
              ) : null}
              <QuestionnaireChoices>
                {item.choices.map((choice) => {
                  const chosen = picked.includes(choice.label);
                  const state = !shown
                    ? null
                    : choice.correct
                      ? "right"
                      : chosen
                        ? "wrong"
                        : "other";
                  return (
                    <QuestionnaireChoice
                      key={choice.label}
                      value={choice.label}
                      {...(quiz
                        ? {
                            // Out of time with nothing picked: the right
                            // one stands checked so the form can go on.
                            checked:
                              chosen ||
                              (late &&
                                picked.length === 0 &&
                                Boolean(choice.correct)),
                            onChange: () => pick(index, item, choice.label),
                          }
                        : {})}
                      data-result={state ?? undefined}
                      className={cn(
                        "rounded-2xl border-transparent bg-background hover:bg-background/70 data-checked:border-primary data-checked:bg-primary/10 dark:data-checked:bg-primary/15",
                        shown && "pointer-events-none",
                        state === "right" &&
                          "border-success/50 bg-success/10 data-checked:border-success/50 data-checked:bg-success/10 dark:data-checked:bg-success/10",
                        state === "wrong" &&
                          "border-destructive/50 bg-destructive/10 data-checked:border-destructive/50 data-checked:bg-destructive/10 dark:data-checked:bg-destructive/10",
                        state === "other" && "opacity-60",
                      )}
                    >
                      <span className="flex items-start gap-2">
                        <span className="min-w-0 flex-1">{choice.label}</span>
                        {state === "right" ? (
                          <CheckIcon
                            aria-label="Right answer"
                            className="size-4 shrink-0 text-success"
                          />
                        ) : state === "wrong" ? (
                          <XIcon
                            aria-label="Your pick"
                            className="size-4 shrink-0 text-destructive"
                          />
                        ) : null}
                      </span>
                      {choice.description ? (
                        <QuestionnaireChoiceDescription>
                          {choice.description}
                        </QuestionnaireChoiceDescription>
                      ) : null}
                    </QuestionnaireChoice>
                  );
                })}
              </QuestionnaireChoices>
              {quiz && item.multiple && !shown ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start max-sm:h-10"
                  disabled={picked.length === 0}
                  onClick={() => reveal(index)}
                >
                  Check answer
                </Button>
              ) : null}
              {shown ? (
                <Verdict item={item} picked={picked} late={late} />
              ) : null}
              {next !== null ? (
                <>
                  {/* Said once, with the full time, so the ticks stay quiet. */}
                  <output className="sr-only">
                    {index < questions.length - 1
                      ? `Next question in ${ADVANCE_MS / 1000} seconds`
                      : `Sending in ${ADVANCE_MS / 1000} seconds`}
                  </output>
                  <p
                    aria-hidden="true"
                    className="text-xs font-semibold text-muted-foreground tabular-nums"
                  >
                    {index < questions.length - 1
                      ? `Next question in ${next}s`
                      : `Sending in ${next}s`}
                  </p>
                </>
              ) : null}
              {item.other && !quiz ? (
                <QuestionnaireInput
                  placeholder="Something else…"
                  aria-label="Something else"
                  autoComplete="off"
                  enterKeyHint="next"
                  maxLength={300}
                />
              ) : null}
            </QuestionnaireItem>
          );
        })}
        <QuestionnaireActions>
          <QuestionnairePrevious />
          <QuestionnaireSkip />
          <QuestionnaireNext />
          <QuestionnaireSubmit>Send</QuestionnaireSubmit>
        </QuestionnaireActions>
      </Questionnaire>
    </section>
  );
}

/** Time left on a timed question, as a number and a draining bar. */
function Countdown({ seconds, total }: { seconds: number; total: number }) {
  const low = seconds <= Math.min(5, Math.ceil(total / 4));
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={cn(
          "flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums",
          low ? "text-destructive" : "text-muted-foreground",
        )}
        role="timer"
        aria-label={`${seconds} seconds left`}
      >
        <TimerIcon className="size-4" aria-hidden="true" />
        {label}
      </span>
      <span
        aria-hidden="true"
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/8"
      >
        <span
          className={cn(
            "block size-full rounded-full motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-linear",
            low ? "bg-destructive" : "bg-primary",
          )}
          style={{ transform: `translateX(${(seconds / total) * 100 - 100}%)` }}
        />
      </span>
    </div>
  );
}

/** Right or wrong, the right answer when it was missed, and why. */
function Verdict({
  item,
  picked,
  late,
}: {
  item: Question;
  picked: string[];
  late: boolean;
}) {
  // Out of time counts as wrong, whatever was ticked.
  const right = !late && picked.length > 0 && isRight(item, picked);
  const answers = item.choices
    .filter((choice) => choice.correct)
    .map((choice) => choice.label);
  return (
    <output
      className={cn(
        "flex animate-rise flex-col gap-1 rounded-lg px-3 py-2.5 text-sm",
        right ? "bg-success/10" : "bg-destructive/10",
      )}
    >
      <p
        className={cn(
          "flex items-center gap-1.5 font-bold",
          right ? "text-success" : "text-destructive",
        )}
      >
        {right ? (
          <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <XIcon className="size-4 shrink-0" aria-hidden="true" />
        )}
        {right ? "Correct" : late ? "Time's up" : "Not quite"}
      </p>
      {right ? null : (
        <p className="text-foreground">
          {answers.length > 1 ? "Right answers: " : "Right answer: "}
          <span className="font-bold">{answers.join(", ")}</span>
        </p>
      )}
      {item.explanation ? (
        <p className="text-pretty text-muted-foreground">{item.explanation}</p>
      ) : null}
    </output>
  );
}

/** The answers as sent, once the user replied. */
function Answered({
  questions,
  output,
}: {
  questions: Question[];
  output: AskToolOutput;
}) {
  if ("dismissed" in output || "stopped" in output) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        <CircleHelpIcon className="size-4 shrink-0" aria-hidden="true" />
        {"stopped" in output ? "Questions stopped" : "Questions dismissed"}
      </p>
    );
  }
  return (
    <dl className="flex flex-col gap-2.5 rounded-3xl bg-muted p-4 text-sm">
      {output.answers.map((item, index) => {
        const asked = questions[index];
        const missed =
          item.correct === false && asked
            ? asked.choices
                .filter((choice) => choice.correct)
                .map((choice) => choice.label)
            : [];
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: answers are fixed
          <div key={index} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-muted-foreground">{item.question}</dt>
            <dd className="flex items-start gap-1.5 font-bold text-foreground">
              {item.correct === true ? (
                <CheckIcon
                  aria-label="Right"
                  className="mt-0.5 size-4 shrink-0 text-success"
                />
              ) : item.correct === false ? (
                <XIcon
                  aria-label="Wrong"
                  className="mt-0.5 size-4 shrink-0 text-destructive"
                />
              ) : null}
              {item.skipped ? (
                <span className="font-normal text-muted-foreground">
                  {item.timedOut ? "Time's up" : "Skipped"}
                </span>
              ) : (
                <span
                  className={cn(
                    item.correct === false &&
                      "line-through decoration-destructive/60",
                  )}
                >
                  {item.answer.join(", ")}
                </span>
              )}
            </dd>
            {missed.length > 0 ? (
              <dd className="text-success font-semibold">
                {missed.join(", ")}
              </dd>
            ) : null}
          </div>
        );
      })}
    </dl>
  );
}
