import { tool, type UIMessage } from "ai";
import { z } from "zod";
import { ASK_TOOL } from "@/lib/assistant-tool-names";

/**
 * Multiple-choice questions for the user. Like the edit tools it has no
 * `execute`: the panel shows a questionnaire and sends the answers back.
 */

export const askToolInput = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(1).max(200),
        description: z
          .string()
          .max(300)
          .optional()
          .describe("A short line under the question, if it needs context."),
        multiple: z
          .boolean()
          .optional()
          .describe("Let the user pick more than one choice."),
        choices: z
          .array(
            z.object({
              label: z.string().min(1).max(120),
              description: z.string().max(200).optional(),
              correct: z
                .boolean()
                .optional()
                .describe(
                  "Quiz only: mark the right answer. The card then shows right or wrong as soon as the user picks.",
                ),
            }),
          )
          .min(2)
          .max(6),
        timeLimit: z
          .number()
          .int()
          .min(5)
          .max(600)
          .optional()
          .describe(
            "Quiz only, when the user asks for a timer: seconds to answer. The card counts down and reveals the answer when time runs out.",
          ),
        explanation: z
          .string()
          .max(400)
          .optional()
          .describe(
            "Quiz only: why the right answer is right, shown after the pick.",
          ),
        other: z
          .boolean()
          .optional()
          .describe("Add a text field for an answer that isn't listed."),
      }),
    )
    .min(1)
    .max(30),
});

export type AskToolInput = z.infer<typeof askToolInput>;

type AskQuestion = AskToolInput["questions"][number];

/** A quiz question: one of its choices is marked right. */
export function isQuiz(question: AskQuestion) {
  return question.choices.some((choice) => choice.correct);
}

/** Whether the picked labels are exactly the right ones. */
export function isRight(question: AskQuestion, picked: string[]) {
  const right = question.choices
    .filter((choice) => choice.correct)
    .map((choice) => choice.label);
  return (
    picked.length === right.length &&
    right.every((label) => picked.includes(label))
  );
}

/** What the ask tool sends back to the model. */
export type AskToolOutput =
  | {
      answers: {
        question: string;
        answer: string[];
        skipped: boolean;
        /** Quiz questions: whether the pick was right. */
        correct?: boolean;
        /** A timed question that ran out before the user picked. */
        timedOut?: boolean;
      }[];
    }
  | { dismissed: true }
  /** The user ended the turn here: nothing goes back until they write. */
  | { stopped: true };

/** Whether a reply's questions were stopped, so it doesn't carry on. */
export function questionsStopped(message: UIMessage | undefined) {
  return (
    message?.role === "assistant" &&
    message.parts.some((part) => {
      if (part.type !== `tool-${ASK_TOOL}`) return false;
      if (!("state" in part) || part.state !== "output-available") return false;
      const output = part.output as AskToolOutput | null;
      return output !== null && "stopped" in output;
    })
  );
}

export function askTools() {
  return {
    [ASK_TOOL]: tool({
      description:
        "Ask the user one or more multiple-choice questions and wait for their answers. Use it when a request is ambiguous and a few clear options would settle it, or to let the user pick between approaches. For a quiz, mark the right choice with correct and add an explanation: the card reveals the result itself. Don't use it for open-ended questions or things you can look up.",
      inputSchema: askToolInput,
    }),
  };
}
