import { DEVICE_KEYS } from "@/lib/device-data";

/**
 * Where an open question card is (picks, revealed answers, timers), kept in
 * this browser by tool call so closing the chat or reloading doesn't reset
 * it. Timers are deadlines, so they keep running while the chat is closed.
 */
export type QuizState = {
  picks: Record<number, string[]>;
  revealed: Record<number, boolean>;
  timedOut: Record<number, boolean>;
  /** When each timed question runs out (ms since epoch), once shown. */
  deadlines: Record<number, number>;
  /** The question on screen. */
  active: number;
  /** When to move on by itself after a timed question's answer shows. */
  advanceAt?: number;
};

/** Dropped a day after they were last touched. */
const KEEP_MS = 24 * 60 * 60 * 1000;

export const emptyQuiz: QuizState = {
  picks: {},
  revealed: {},
  timedOut: {},
  deadlines: {},
  active: 0,
};

const keyOf = (toolCallId: string) => DEVICE_KEYS.quizPrefix + toolCallId;

export function loadQuiz(toolCallId: string): QuizState {
  try {
    const saved = window.localStorage.getItem(keyOf(toolCallId));
    if (!saved) return emptyQuiz;
    const { state } = JSON.parse(saved) as { state: QuizState };
    return { ...emptyQuiz, ...state };
  } catch {
    return emptyQuiz;
  }
}

export function saveQuiz(toolCallId: string, state: QuizState) {
  try {
    const store = window.localStorage;
    const now = Date.now();
    for (const key of Object.keys(store)) {
      if (!key.startsWith(DEVICE_KEYS.quizPrefix)) continue;
      const savedAt = JSON.parse(store.getItem(key) ?? "{}").savedAt ?? 0;
      if (now - savedAt > KEEP_MS) store.removeItem(key);
    }
    store.setItem(keyOf(toolCallId), JSON.stringify({ state, savedAt: now }));
  } catch {
    // Storage blocked or full: the card still works, it just won't resume.
  }
}

export function clearQuiz(toolCallId: string) {
  try {
    window.localStorage.removeItem(keyOf(toolCallId));
  } catch {
    // Storage blocked: nothing was kept.
  }
}
