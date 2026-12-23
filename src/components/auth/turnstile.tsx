"use client";

import { useState } from "react";
import Turnstile from "react-turnstile";
import { useTheme } from "@/components/theme-toggle";

/**
 * Cloudflare Turnstile token for an auth form. `siteKey` null means the
 * check is off: the widget renders nothing and the form needs no token.
 * Tokens are single-use, so call `reset` after every submit.
 */
export function useTurnstile(siteKey: string | null) {
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  return {
    ready: !siteKey || token !== null,
    headers: token ? { "x-captcha-response": token } : undefined,
    reset() {
      setToken(null);
      setResetKey((key) => key + 1);
    },
    widgetProps: { siteKey, resetKey, onTokenChange: setToken },
  };
}

export function TurnstileWidget({
  siteKey,
  resetKey,
  onTokenChange,
  onError,
}: {
  siteKey: string | null;
  resetKey: number;
  onTokenChange: (token: string | null) => void;
  onError: () => void;
}) {
  const { theme } = useTheme();
  if (!siteKey) return null;
  return (
    <Turnstile
      key={resetKey}
      sitekey={siteKey}
      theme={theme}
      size="flexible"
      onVerify={onTokenChange}
      onExpire={() => onTokenChange(null)}
      onError={() => {
        onTokenChange(null);
        onError();
      }}
    />
  );
}
