/**
 * What this browser keeps about the signed-in account, by `localStorage`
 * key. Preferences (theme, date format, view modes, panel width, assistant
 * model on built-in providers and window frame) are not personal and stay.
 */
export const DEVICE_KEYS = {
  /** Custom provider choices belong to one account. */
  assistantModel: "assistant-model",
  /** The assistant chat open last. */
  lastChat: "assistant-chat",
  /** Picks, revealed answers and timers of an open assistant quiz, one
   * entry per question card. */
  quizPrefix: "assistant-quiz:",
} as const;

/**
 * Called when nobody is signed in any more (sign-out, or the login page
 * showing after a session ended): forgets everything personal so the next
 * person on this browser starts clean.
 */
export function forgetSignedInData() {
  try {
    const store = window.localStorage;
    store.removeItem(DEVICE_KEYS.lastChat);
    for (const key of Object.keys(store)) {
      if (key.startsWith(DEVICE_KEYS.quizPrefix)) store.removeItem(key);
    }
    const model = store.getItem(DEVICE_KEYS.assistantModel);
    if (model) {
      try {
        if (JSON.parse(model)?.provider?.startsWith("custom-")) {
          store.removeItem(DEVICE_KEYS.assistantModel);
        }
      } catch {
        store.removeItem(DEVICE_KEYS.assistantModel);
      }
    }
  } catch {
    // Storage blocked: there is nothing kept to forget.
  }
}
