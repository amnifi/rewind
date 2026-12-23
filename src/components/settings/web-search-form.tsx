"use client";

import { KeyRoundIcon, SearchIcon } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import {
  saveWebSearchSettings,
  testWebSearch,
} from "@/app/app/(settings)/settings/ai/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { AuthError } from "@/components/auth/auth-fields";
import { settingsCardClass } from "@/components/settings/settings-panels";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type {
  AiSettingsScope,
  WebSearchAuth,
  WebSearchSettingsView,
} from "@/lib/ai-settings";
import { cn } from "@/lib/utils";

const controlClass = "h-10 md:h-9";

const AUTH_LABELS: Record<WebSearchAuth, string> = {
  none: "None (private network)",
  bearer: "Bearer token",
  oauth: "OAuth client credentials",
};

function SecretHint({
  saved,
  changed,
  what,
}: {
  saved: boolean;
  changed: boolean;
  what: string;
}) {
  return (
    <FieldDescription className="flex items-start gap-1.5">
      <KeyRoundIcon className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {saved
          ? changed
            ? `Enter the ${what} again for the new address.`
            : `A ${what} is saved. Leave blank to keep it.`
          : `No ${what} saved yet.`}{" "}
        Stored encrypted, never shown again.
      </span>
    </FieldDescription>
  );
}

/**
 * The user's own SearXNG: its address and whatever guards it. Every field
 * stays mounted (hidden when its sign-in isn't picked) so switching the
 * sign-in back and forth doesn't throw away what was typed.
 */
export function WebSearchForm({
  settings,
  scope = "user",
}: {
  settings: WebSearchSettingsView;
  /** "app" edits the server's shared settings, from the admin page. */
  scope?: AiSettingsScope;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [saving, startSaving] = useTransition();
  const [testing, startTesting] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [url, setUrl] = useState(settings.url ?? "");
  const [auth, setAuth] = useState<WebSearchAuth>(settings.auth);
  const [tokenUrl, setTokenUrl] = useState(settings.tokenUrl ?? "");
  const [clientId, setClientId] = useState(settings.clientId ?? "");
  const [token, setToken] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const trimmed = (value: string) => value.trim().replace(/\/+$/, "");
  const urlChanged =
    trimmed(url).replace(/\/search$/, "") !== (settings.url ?? "");
  const clientChanged =
    trimmed(tokenUrl) !== (settings.tokenUrl ?? "") ||
    clientId.trim() !== (settings.clientId ?? "");

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startSaving(async () => {
      const result = await saveWebSearchSettings(scope, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setToken("");
      setClientSecret("");
      toast.success("Web search saved");
    });
  }

  function onTest() {
    if (!form.current) return;
    const formData = new FormData(form.current);
    setError(null);
    startTesting(async () => {
      const result = await testWebSearch(scope, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const { results, first } = result.data;
      toast.success(
        results ? `Search works: ${results} results` : "Search works",
        {
          description: first
            ? `First: ${first}`
            : "No results came back for the test query.",
        },
      );
    });
  }

  return (
    <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className={cn(settingsCardClass, "flex flex-col gap-6 p-4 sm:p-5")}>
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <FieldLabel htmlFor={`${id}-enabled`}>Use web search</FieldLabel>
            <p className="text-sm text-muted-foreground">
              {scope === "app"
                ? "Lets AI look things up on the web through this server's SearXNG."
                : "Lets AI look things up on the web through your SearXNG."}
            </p>
          </div>
          <Switch
            id={`${id}-enabled`}
            name="webSearch.enabled"
            value="1"
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>

        <Field>
          <FieldLabel htmlFor={`${id}-url`}>SearXNG address</FieldLabel>
          <Input
            id={`${id}-url`}
            name="webSearch.url"
            type="url"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://search.example.com"
            required={enabled}
            autoComplete="off"
            spellCheck={false}
            className={controlClass}
          />
          <FieldDescription>
            The instance's root or its <code>/search</code> endpoint. JSON must
            be allowed in its <code>search.formats</code>.
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor={`${id}-auth`}>Sign-in</FieldLabel>
          <ChoiceSelect
            id={`${id}-auth`}
            name="webSearch.auth"
            value={auth}
            onChange={setAuth}
            options={(Object.keys(AUTH_LABELS) as WebSearchAuth[]).map(
              (value) => ({ value, label: AUTH_LABELS[value] }),
            )}
            className="sm:w-72"
          />
          <FieldDescription>
            OAuth fits an instance behind Zitadel, Keycloak or similar: a fresh
            token is fetched as needed.
          </FieldDescription>
        </Field>

        <div hidden={auth !== "bearer"}>
          <Field>
            <FieldLabel htmlFor={`${id}-token`}>Bearer token</FieldLabel>
            <Input
              id={`${id}-token`}
              name="webSearch.token"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder={settings.hasToken && !urlChanged ? "••••" : ""}
              autoComplete="new-password"
              spellCheck={false}
              className={controlClass}
            />
            <SecretHint
              saved={settings.hasToken}
              changed={urlChanged}
              what="token"
            />
          </Field>
        </div>

        <div hidden={auth !== "oauth"} className="flex flex-col gap-6">
          <Field>
            <FieldLabel htmlFor={`${id}-token-url`}>Token URL</FieldLabel>
            <Input
              id={`${id}-token-url`}
              name="webSearch.tokenUrl"
              type="url"
              inputMode="url"
              value={tokenUrl}
              onChange={(event) => setTokenUrl(event.target.value)}
              placeholder="https://sso.example.com/oauth/v2/token"
              autoComplete="off"
              spellCheck={false}
              className={controlClass}
            />
          </Field>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-client-id`}>Client ID</FieldLabel>
              <Input
                id={`${id}-client-id`}
                name="webSearch.clientId"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                className={controlClass}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-client-secret`}>
                Client secret
              </FieldLabel>
              <Input
                id={`${id}-client-secret`}
                name="webSearch.clientSecret"
                type="password"
                value={clientSecret}
                onChange={(event) => setClientSecret(event.target.value)}
                placeholder={
                  settings.hasClientSecret && !clientChanged ? "••••" : ""
                }
                autoComplete="new-password"
                spellCheck={false}
                className={controlClass}
              />
            </Field>
          </div>
          <SecretHint
            saved={settings.hasClientSecret}
            changed={clientChanged}
            what="client secret"
          />
          <div className="grid gap-6 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-project-id`}>
                Zitadel project ID
              </FieldLabel>
              <Input
                id={`${id}-project-id`}
                name="webSearch.projectId"
                defaultValue={settings.projectId ?? ""}
                inputMode="numeric"
                placeholder="389536441354420227"
                autoComplete="off"
                spellCheck={false}
                className={controlClass}
              />
              <FieldDescription>
                Required for Zitadel: asks for a token meant for that project.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-scope`}>Other scopes</FieldLabel>
              <Input
                id={`${id}-scope`}
                name="webSearch.scope"
                defaultValue={settings.scope ?? ""}
                autoComplete="off"
                spellCheck={false}
                className={controlClass}
              />
              <FieldDescription>
                Optional, space-separated. Keycloak and others may need some.
              </FieldDescription>
            </Field>
          </div>
        </div>
      </div>

      <AuthError message={error} reveal />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          disabled={saving || testing}
          className="h-12 w-full sm:h-10 sm:w-auto"
        >
          {saving ? <Spinner /> : null}
          {saving ? "Saving…" : "Save web search"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onTest}
          disabled={saving || testing || !url.trim()}
          className="h-12 w-full sm:h-10 sm:w-auto"
        >
          {testing ? <Spinner /> : <SearchIcon />}
          {testing ? "Searching…" : "Test search"}
        </Button>
      </div>
    </form>
  );
}
