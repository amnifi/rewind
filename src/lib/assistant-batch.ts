import { z } from "zod";

/** Most items one assistant call may touch. */
export const BATCH_MAX = 50;

/** One or more ids, each acted on in turn. */
export function batchIds(item: z.ZodString, max = BATCH_MAX) {
  return z
    .array(item)
    .min(1)
    .max(max)
    .describe(`One or more ids (up to ${max}); pass several to act on all.`);
}

export type BatchItem = { id: string; title: string } & Record<string, unknown>;
export type BatchFailure = { id: string; error: string };

const isFailure = (
  result: BatchItem | { error: string },
): result is { error: string } => typeof result.error === "string";

/**
 * Runs `run` on each item in order, so one bad id doesn't stop the rest;
 * repeated keys run once.
 * Returns what worked as `items` and what didn't as `failed`; when nothing
 * worked it is an `{ error }`, like any other failed tool call.
 */
export async function eachItem<T>(
  inputs: readonly T[],
  key: (input: T, index: number) => string,
  run: (input: T) => Promise<BatchItem | { error: string }>,
) {
  const items: BatchItem[] = [];
  const failed: BatchFailure[] = [];
  const seen = new Set<string>();
  for (const [index, input] of inputs.entries()) {
    const id = key(input, index);
    if (seen.has(id)) continue;
    seen.add(id);
    const result = await run(input);
    if (isFailure(result)) failed.push({ id, error: result.error });
    else items.push(result);
  }
  if (!items.length) {
    return {
      error:
        failed.length === 1
          ? failed[0].error
          : `None of the ${failed.length} worked: ${failed[0]?.error ?? ""}`,
      failed,
    };
  }
  return { items, ...(failed.length ? { failed } : {}) };
}
