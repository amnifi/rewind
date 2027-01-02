"use client";

import {
  KeyRoundIcon,
  RefreshCwIcon,
  RouteIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  listAiModels,
  saveAiSettings,
} from "@/app/app/(settings)/settings/ai/actions";
import { ChoiceSelect } from "@/components/app/choice-select";
import { AuthError } from "@/components/auth/auth-fields";
import {
  SettingsRowIcon,
  SettingsSection,
  settingsCardClass,
} from "@/components/settings/settings-panels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import {
  AI_MODEL_KINDS,
  type AiModelChoice,
  type AiModelKind,
  type AiModelOption,
  type AiProvider,
  type AiSettingsScope,
  type AiSettingsView,
  isCustomProvider,
  MAX_CUSTOM_PROVIDERS,
  OPENROUTER_BASE_URL,
  providerIds,
  providerLabel,
} from "@/lib/ai-settings";
import { cn } from "@/lib/utils";

const controlClass = "h-10 md:h-9";

const JOBS: Record<AiModelKind, { label: string; hint: string }> = {
  text: {
    label: "Text model",
    hint: "Chat, summaries and anything that reads and writes text.",
  },
  vision: {
    label: "Vision model",
    hint: "Used for chats with images, including earlier turns. A manual chat selection overrides this. Enter the model ID if image support isn’t listed.",
  },
};

/** Rendering hundreds of rows at once makes the popup sluggish on a phone. */
const LIST_LIMIT = 100;

function ModelPicker({
  id,
  name,
  models,
  value,
  onChange,
  loading,
}: {
  id: string;
  name: string;
  models: AiModelOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  loading: boolean;
}) {
  const [query, setQuery] = useState(value ?? "");
  const names = useMemo(
    () => new Map(models.map((m) => [m.id, m.name ?? ""])),
    [models],
  );

  // The provider's ids, plus the saved one if the provider no longer lists
  // it, plus whatever is typed, so a model missing from the list can still
  // be chosen by its exact id.
  const typed = query.trim();
  const items = useMemo(() => {
    const ids = models.map((m) => m.id);
    const known = new Set(ids);
    for (const extra of [value, typed]) {
      if (extra && !known.has(extra)) {
        ids.unshift(extra);
        known.add(extra);
      }
    }
    return ids;
  }, [models, value, typed]);

  return (
    <div className="min-w-0 flex-1">
      <Combobox
        items={items}
        value={value}
        onValueChange={(next) => onChange((next as string | null) ?? null)}
        onInputValueChange={setQuery}
        filter={(item: string, q: string) => {
          const needle = q.trim().toLowerCase();
          if (!needle) return true;
          return (
            item.toLowerCase().includes(needle) ||
            (names.get(item) ?? "").toLowerCase().includes(needle)
          );
        }}
        limit={LIST_LIMIT}
        autoHighlight
      >
        <ComboboxInput
          id={id}
          placeholder={
            loading ? "Loading models…" : "Search or type a model id…"
          }
          showClear={value !== null}
          className={cn(controlClass, "w-full")}
          autoComplete="off"
          spellCheck={false}
        />
        <ComboboxContent>
          <ComboboxEmpty>No models match.</ComboboxEmpty>
          <ComboboxList>
            {(item: string) => {
              const modelName = names.get(item);
              return (
                <ComboboxItem key={item} value={item} className="min-h-10">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs">{item}</span>
                    {modelName ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {modelName}
                      </span>
                    ) : names.has(item) ? null : (
                      <span className="block truncate text-xs text-muted-foreground">
                        Not in the provider's list
                      </span>
                    )}
                  </span>
                </ComboboxItem>
              );
            }}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <input type="hidden" name={name} value={value ?? ""} />
    </div>
  );
}

type Draft = {
  name?: string;
  baseUrl: string;
  apiKey: string;
  clearKey: boolean;
};

export function AiSettingsForm({
  settings,
  scope = "user",
}: {
  settings: AiSettingsView;
  /** "app" edits the server's shared settings, from the admin page. */
  scope?: AiSettingsScope;
}) {
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<AiProvider, Draft>>(() => {
    const initial = {} as Record<AiProvider, Draft>;
    for (const id of providerIds(settings.providers)) {
      const { name, baseUrl } = settings.providers[id];
      initial[id] = { name, baseUrl, apiKey: "", clearKey: false };
    }
    return initial;
  });
  const requests = useRef(new Map<AiProvider, symbol>());
  const [models, setModels] = useState<
    Partial<Record<AiProvider, AiModelOption[]>>
  >({});
  const [loading, setLoading] = useState<Partial<Record<AiProvider, boolean>>>(
    {},
  );
  const [modelsErrors, setModelsErrors] = useState<
    Partial<Record<AiProvider, string | null>>
  >({});
  const [chosen, setChosen] = useState<Record<AiModelKind, AiModelChoice>>(
    settings.models,
  );
  const [freeOnly, setFreeOnly] = useState(settings.freeModelsOnly);

  function removeProvider(provider: AiProvider) {
    setDrafts((current) => {
      const next = { ...current };
      delete next[provider];
      return next;
    });
    setChosen((current) => {
      const next = { ...current };
      for (const kind of AI_MODEL_KINDS) {
        if (next[kind].provider === provider)
          next[kind] = { provider: "openrouter", model: null };
      }
      return next;
    });
  }

  function updateDraft(provider: AiProvider, patch: Partial<Draft>) {
    if (
      patch.baseUrl !== undefined ||
      patch.apiKey !== undefined ||
      patch.clearKey
    ) {
      requests.current.delete(provider);
      setLoading((current) => ({ ...current, [provider]: false }));
      setModels((current) => ({ ...current, [provider]: [] }));
      setModelsErrors((current) => ({ ...current, [provider]: null }));
    }
    setDrafts((current) => ({
      ...current,
      [provider]: { ...current[provider], ...patch },
    }));
  }

  async function loadModels(
    provider: AiProvider,
    baseUrl = drafts[provider].baseUrl,
    apiKey = drafts[provider].apiKey,
    refresh = true,
  ) {
    setModelsErrors((current) => ({ ...current, [provider]: null }));
    const request = Symbol();
    requests.current.set(provider, request);
    setLoading((current) => ({ ...current, [provider]: true }));
    const result = await listAiModels(scope, {
      provider,
      baseUrl,
      apiKey,
      refresh,
    }).catch(() => ({
      ok: false as const,
      error: "Couldn't load the provider’s models.",
    }));
    if (requests.current.get(provider) !== request) return;
    requests.current.delete(provider);
    setLoading((current) => ({ ...current, [provider]: false }));
    if (!result.ok) {
      setModelsErrors((current) => ({ ...current, [provider]: result.error }));
      return;
    }
    setModels((current) => ({ ...current, [provider]: result.data.models }));
  }

  // Only load the current jobs. Other connections load when selected.
  // biome-ignore lint/correctness/useExhaustiveDependencies: initial saved choices only.
  useEffect(() => {
    for (const provider of new Set(
      Object.values(settings.models).map((choice) => choice.provider),
    )) {
      const saved = settings.providers[provider];
      if (provider === "openrouter" || saved.hasApiKey)
        void loadModels(provider, saved.baseUrl, "", false);
    }
  }, []);

  const byKind = useMemo(() => {
    const lists = {} as Record<
      AiProvider,
      Record<AiModelKind, AiModelOption[]>
    >;
    for (const provider of providerIds(models)) {
      lists[provider] = { text: [], vision: [] };
      for (const model of models[provider] ?? []) {
        if (freeOnly && !model.free) continue;
        for (const kind of model.kinds) lists[provider][kind].push(model);
      }
    }
    return lists;
  }, [models, freeOnly]);

  /** Free models only run on OpenRouter, so other choices move there. */
  function toggleFreeOnly(next: boolean) {
    setFreeOnly(next);
    if (!next) return;
    setChosen((current) => {
      const moved = { ...current };
      for (const kind of AI_MODEL_KINDS) {
        if (moved[kind].provider !== "openrouter") {
          moved[kind] = { provider: "openrouter", model: null };
        }
      }
      return moved;
    });
  }

  function chooseProvider(kind: AiModelKind, provider: AiProvider) {
    // A model id means nothing to the other provider: go back to the saved
    // one if this is the saved provider, else start empty.
    const saved = settings.models[kind];
    const draft = drafts[provider];
    if (
      !loading[provider] &&
      !models[provider]?.length &&
      !draft.clearKey &&
      (provider === "openrouter" || settings.providers[provider]?.hasApiKey) &&
      !draft.apiKey &&
      draft.baseUrl === settings.providers[provider]?.baseUrl
    ) {
      void loadModels(provider, draft.baseUrl, "", false);
    }
    setChosen((current) => ({
      ...current,
      [kind]: {
        provider,
        model: saved.provider === provider ? saved.model : null,
      },
    }));
  }

  function renderJob(kind: AiModelKind) {
    const choice = chosen[kind];
    const providers = providerIds(drafts).filter(
      (p) => !freeOnly || p === "openrouter",
    );
    const fieldId = `${id}-${kind}`;
    return (
      <Field key={kind}>
        <FieldLabel htmlFor={fieldId}>{JOBS[kind].label}</FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row">
          <ChoiceSelect
            name={`${kind}.provider`}
            value={choice.provider}
            onChange={(next) => chooseProvider(kind, next)}
            disabled={providers.length < 2}
            aria-label={`${JOBS[kind].label} provider`}
            options={providers.map((provider) => ({
              value: provider,
              label: providerLabel(provider, drafts[provider].name),
            }))}
            className="sm:w-40 sm:shrink-0"
          />
          {/* A disabled select isn't submitted. */}
          {providers.length < 2 ? (
            <input
              type="hidden"
              name={`${kind}.provider`}
              value={choice.provider}
            />
          ) : null}
          {/* Keyed so the typed query resets with the provider. */}
          <ModelPicker
            key={choice.provider}
            id={fieldId}
            name={`${kind}.model`}
            models={byKind[choice.provider]?.[kind] ?? []}
            value={choice.model}
            onChange={(model) =>
              setChosen((current) => ({
                ...current,
                [kind]: { ...current[kind], model },
              }))
            }
            loading={!!loading[choice.provider]}
          />
        </div>
        <FieldDescription>{JOBS[kind].hint}</FieldDescription>
      </Field>
    );
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      const result = await saveAiSettings(scope, formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      for (const provider of providerIds(drafts)) {
        setDrafts((current) => ({
          ...current,
          [provider]: { ...current[provider], apiKey: "", clearKey: false },
        }));
      }
      toast.success("AI settings saved");
    });
  }

  const atLimit =
    Object.keys(drafts).filter(isCustomProvider).length >= MAX_CUSTOM_PROVIDERS;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-7 sm:gap-8">
      <SettingsSection
        title="Providers"
        description={
          scope === "app"
            ? "This server's keys, for everyone who hasn't added their own while sharing is on."
            : "Your own keys, used only for your requests."
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          {providerIds(drafts).map((provider) => {
            const custom = isCustomProvider(provider);
            const saved = settings.providers[provider] ?? {
              baseUrl: "",
              hasApiKey: false,
              apiKeyHint: null,
            };
            const draft = drafts[provider];
            const claude = provider === "anthropic";
            const urlChanged =
              draft.baseUrl.trim().replace(/\/+$/, "") !== saved.baseUrl;
            const keyStatus = draft.clearKey
              ? "The saved key will be removed."
              : saved.hasApiKey
                ? `A key ending in ${saved.apiKeyHint ?? "····"} is saved. ${
                    urlChanged
                      ? "Enter it again for the new base URL."
                      : "Leave blank to keep it."
                  }`
                : "No key saved yet.";
            const fieldId = `${id}-${provider}`;
            return (
              <div
                key={provider}
                className={cn(
                  settingsCardClass,
                  "flex min-w-0 flex-col gap-4 p-4 sm:p-5",
                )}
              >
                <div className="flex items-center gap-3">
                  <SettingsRowIcon
                    icon={claude ? SparklesIcon : RouteIcon}
                    tone={claude ? "violet" : "indigo"}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[0.9375rem] font-semibold text-foreground">
                      {providerLabel(provider, drafts[provider].name)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {claude
                        ? "Anthropic's own API"
                        : provider === "openai"
                          ? "OpenAI’s own API"
                          : custom
                            ? "OpenAI-compatible API"
                            : "or any OpenAI-compatible API"}
                    </p>
                  </div>
                </div>
                {custom ? (
                  <>
                    <input
                      type="hidden"
                      name="customProvider"
                      value={provider}
                    />
                    <Field>
                      <FieldLabel htmlFor={`${fieldId}-name`}>
                        Provider name
                      </FieldLabel>
                      <Input
                        id={`${fieldId}-name`}
                        name={`${provider}.name`}
                        required
                        maxLength={50}
                        autoComplete="off"
                        className={controlClass}
                        value={draft.name ?? ""}
                        onChange={(event) =>
                          updateDraft(provider, { name: event.target.value })
                        }
                      />
                    </Field>
                  </>
                ) : null}
                {claude || provider === "openai" ? null : (
                  <Field>
                    <FieldLabel htmlFor={`${fieldId}-url`}>Base URL</FieldLabel>
                    <Input
                      id={`${fieldId}-url`}
                      name={`${provider}.baseUrl`}
                      type="url"
                      inputMode="url"
                      value={draft.baseUrl}
                      onChange={(event) =>
                        updateDraft(provider, { baseUrl: event.target.value })
                      }
                      required
                      autoComplete="off"
                      spellCheck={false}
                      className={controlClass}
                    />
                    <FieldDescription>
                      {custom ? (
                        "Enter the API root, such as https://example.com/v1. Leave off /chat/completions."
                      ) : draft.baseUrl !== OPENROUTER_BASE_URL ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft(provider, {
                              baseUrl: OPENROUTER_BASE_URL,
                            })
                          }
                          className="inline-flex min-h-10 items-center font-medium text-primary underline-offset-2 hover:underline md:min-h-0"
                        >
                          Use OpenRouter
                        </button>
                      ) : (
                        "OpenRouter by default."
                      )}
                    </FieldDescription>
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor={`${fieldId}-key`}>API key</FieldLabel>
                  <Input
                    id={`${fieldId}-key`}
                    name={`${provider}.apiKey`}
                    type="password"
                    value={draft.apiKey}
                    onChange={(event) =>
                      updateDraft(provider, { apiKey: event.target.value })
                    }
                    disabled={draft.clearKey}
                    placeholder={
                      saved.hasApiKey
                        ? `•••• ${saved.apiKeyHint ?? ""}`
                        : claude
                          ? "sk-ant-…"
                          : provider === "openai"
                            ? "sk-…"
                            : custom
                              ? "API key"
                              : "sk-or-…"
                    }
                    autoComplete="new-password"
                    spellCheck={false}
                    className={controlClass}
                  />
                  <FieldDescription className="flex items-start gap-1.5">
                    <KeyRoundIcon className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      {keyStatus} Stored encrypted, never shown again.
                    </span>
                  </FieldDescription>
                  {saved.hasApiKey ? (
                    <div className="flex min-h-10 items-center gap-2">
                      <Checkbox
                        id={`${fieldId}-clear`}
                        name={`${provider}.clearApiKey`}
                        value="1"
                        checked={draft.clearKey}
                        onCheckedChange={(checked) =>
                          updateDraft(provider, { clearKey: checked === true })
                        }
                      />
                      <FieldLabel
                        htmlFor={`${fieldId}-clear`}
                        className="font-normal"
                      >
                        Remove the saved key
                      </FieldLabel>
                    </div>
                  ) : null}
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loading[provider] || draft.clearKey}
                    onClick={() => void loadModels(provider)}
                    className={controlClass}
                  >
                    {loading[provider] ? <Spinner /> : <RefreshCwIcon />}
                    {loading[provider] ? "Loading models…" : "Load models"}
                  </Button>
                  {models[provider]?.length ? (
                    <span className="num text-sm text-muted-foreground">
                      {models[provider]?.length} models
                    </span>
                  ) : null}
                </div>
                {custom ? (
                  <Button
                    type="button"
                    className={controlClass}
                    variant="outline"
                    disabled={pending}
                    onClick={() => removeProvider(provider)}
                  >
                    Remove provider
                  </Button>
                ) : null}
                {modelsErrors[provider] ? (
                  <Alert className="rounded-xl border-warning/40 bg-background text-warning">
                    <TriangleAlertIcon />
                    <AlertDescription>
                      {modelsErrors[provider]} You can still type a model id.
                    </AlertDescription>
                  </Alert>
                ) : null}
              </div>
            );
          })}
        </div>
        {providerIds(settings.providers)
          .filter((id) => !drafts[id])
          .map((id) => (
            <input key={id} type="hidden" name="removeProvider" value={id} />
          ))}
        <Button
          type="button"
          variant="outline"
          className="min-h-10 w-full whitespace-normal sm:w-fit"
          disabled={pending || atLimit}
          onClick={() =>
            updateDraft(`custom-${crypto.randomUUID()}`, {
              name: "",
              baseUrl: "",
              apiKey: "",
              clearKey: false,
            })
          }
        >
          {atLimit
            ? `Limit of ${MAX_CUSTOM_PROVIDERS} custom providers reached`
            : "Add OpenAI-compatible provider"}
        </Button>
      </SettingsSection>

      <SettingsSection
        title="Models"
        description="Pick the provider and model for each job."
      >
        <div
          className={cn(settingsCardClass, "flex flex-col gap-6 p-4 sm:p-5")}
        >
          {scope === "app" ? (
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <FieldLabel htmlFor={`${id}-free-only`}>
                  Free models only
                </FieldLabel>
                <p className="text-sm text-muted-foreground">
                  Only free OpenRouter models are listed here and in the
                  assistant for everyone using these settings.
                </p>
              </div>
              <Switch
                id={`${id}-free-only`}
                name="freeModelsOnly"
                value="1"
                checked={freeOnly}
                onCheckedChange={toggleFreeOnly}
              />
            </div>
          ) : null}
          {AI_MODEL_KINDS.map(renderJob)}
        </div>
      </SettingsSection>

      <AuthError message={error} reveal />

      <div>
        <Button
          type="submit"
          disabled={pending}
          className="h-12 w-full sm:h-10 sm:w-auto"
        >
          {pending ? <Spinner /> : null}
          {pending ? "Saving…" : "Save AI settings"}
        </Button>
      </div>
    </form>
  );
}
