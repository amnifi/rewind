"use client";

import { ChevronRightIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  type DiagramPlugin,
  defaultRemarkPlugins,
  type MermaidErrorComponentProps,
  type PluginConfig,
  Streamdown,
} from "streamdown";
import { useTheme } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { calloutStyle } from "@/lib/callout-types";
import { ChartBlock } from "./chart-block";
import { safeDiagrams, safeMedia } from "./safe-media";
import { type Source, sourceLinks } from "./sources";

/* Callouts ---------------------------------------------------------------- */

/** The bits of mdast the callout pass touches. */
type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, string> };
};

/** `[!type]` with an optional fold sign and title, as the editor writes. */
const HEADER = /^\[!([^\]\s]+)\]([+-]?)[ \t]*(.*)$/;

function plain(node: MdNode): string {
  return node.value ?? (node.children ?? []).map(plain).join("");
}

/**
 * Takes a quote's `[!type] Title` line off its first paragraph; null when
 * the quote isn't a callout.
 */
function takeHeader(quote: MdNode) {
  const first = quote.children?.[0];
  const parts = first?.type === "paragraph" ? first.children : undefined;
  const lead = parts?.[0];
  if (!first || !parts || lead?.type !== "text" || !lead.value) return null;
  const end = lead.value.indexOf("\n");
  const match = HEADER.exec(end === -1 ? lead.value : lead.value.slice(0, end));
  if (!match) return null;
  let title = match[3];
  if (end !== -1) {
    lead.value = lead.value.slice(end + 1);
  } else {
    // A formatted title runs on through inline nodes to the line's end.
    parts.shift();
    while (parts.length) {
      const next = parts[0];
      if (next.type === "break") {
        parts.shift();
        break;
      }
      const newline =
        next.type === "text" ? (next.value ?? "").indexOf("\n") : -1;
      if (newline !== -1) {
        title += (next.value ?? "").slice(0, newline);
        next.value = (next.value ?? "").slice(newline + 1);
        break;
      }
      title += plain(next);
      parts.shift();
    }
  }
  if (parts.every((part) => part.type === "text" && !part.value?.trim())) {
    quote.children?.shift();
  }
  return { kind: match[1], fold: match[2], heading: title.trim() };
}

/** Turns Obsidian-style callout quotes into `<callout>` elements. */
function remarkCallouts() {
  const walk = (node: MdNode) => {
    for (const child of node.children ?? []) {
      if (child.type === "blockquote") {
        const header = takeHeader(child);
        if (header) child.data = { hName: "callout", hProperties: header };
      }
      walk(child);
    }
  };
  return walk;
}

const REMARK_PLUGINS = [...Object.values(defaultRemarkPlugins), remarkCallouts];
const ALLOWED_TAGS = { callout: ["kind", "fold", "heading"] };

function Callout({
  kind = "",
  fold = "",
  heading,
  children,
}: {
  kind?: string;
  fold?: string;
  heading?: string;
  children?: ReactNode;
}) {
  const style = calloutStyle(kind);
  const Icon = style.icon;
  const title = (
    <span className="flex min-w-0 items-center gap-2 font-semibold text-(--callout)">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{heading || style.label}</span>
    </span>
  );
  const body = (
    <div className="mt-1.5 min-w-0 space-y-2 pl-6 [&>*:first-child]:mt-0">
      {children}
    </div>
  );
  if (fold) {
    return (
      <details
        data-callout-tone={style.tone}
        open={fold === "+"}
        className="assistant-callout group/callout"
      >
        <summary className="flex cursor-pointer list-none items-center gap-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronRightIcon
            className="size-4 shrink-0 text-(--callout) transition-transform group-open/callout:rotate-90"
            aria-hidden="true"
          />
        </summary>
        {body}
      </details>
    );
  }
  return (
    <aside data-callout-tone={style.tone} className="assistant-callout">
      {title}
      {body}
    </aside>
  );
}

/* Diagrams ---------------------------------------------------------------- */

let mermaidLoad: Promise<DiagramPlugin> | null = null;

/** Loads Mermaid the first time a reply has a diagram; it's large. */
function useMermaid(wanted: boolean) {
  const [plugin, setPlugin] = useState<DiagramPlugin | null>(null);
  useEffect(() => {
    if (!wanted || plugin) return;
    let live = true;
    mermaidLoad ??= import("@streamdown/mermaid").then((mod) =>
      safeDiagrams(mod.mermaid),
    );
    mermaidLoad.then((loaded) => {
      if (live) setPlugin(loaded);
    });
    return () => {
      live = false;
    };
  }, [wanted, plugin]);
  return plugin;
}

function DiagramError({ chart, error, retry }: MermaidErrorComponentProps) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-destructive/30 bg-background p-3.5 text-sm">
      <p className="font-semibold text-destructive">
        Couldn't draw this diagram: {error}
      </p>
      <details>
        <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
          Show code
        </summary>
        <pre className="mt-2 overflow-x-auto rounded-xl border bg-background p-2 text-xs">
          {chart}
        </pre>
      </details>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="self-start max-sm:h-10"
        onClick={retry}
      >
        Try again
      </Button>
    </div>
  );
}

const RENDERERS: NonNullable<PluginConfig["renderers"]> = [
  { language: "chart", component: ChartBlock },
];

/* Reply ------------------------------------------------------------------- */

/**
 * A reply's Markdown: editor-style callouts, ```chart fences drawn as
 * charts, ```mermaid fences as diagrams, and links that cite their sources.
 */
export function ReplyMarkdown({
  children,
  streaming,
  sources,
}: {
  children: string;
  streaming: boolean;
  sources: Source[];
}) {
  const { theme } = useTheme();
  const hasDiagram = children.includes("```mermaid");
  const mermaid = useMermaid(hasDiagram);
  const plugins = useMemo<PluginConfig>(
    () =>
      mermaid ? { renderers: RENDERERS, mermaid } : { renderers: RENDERERS },
    [mermaid],
  );
  const components = useMemo(
    () => ({
      ...sourceLinks(sources),
      ...safeMedia,
      callout: Callout,
    }),
    [sources],
  );
  const dark = theme === "dark";

  return (
    <Streamdown
      // Diagrams take the theme when drawn, so a theme change redraws them.
      key={hasDiagram ? theme : undefined}
      isAnimating={streaming}
      components={components}
      remarkPlugins={REMARK_PLUGINS}
      allowedTags={ALLOWED_TAGS}
      plugins={plugins}
      mermaid={{
        config: {
          theme: dark ? "dark" : "neutral",
          // Mermaid 12 defaults to the neo look and ELK layout; keep the
          // classic look and dagre layout replies have always drawn with.
          look: "classic",
          layout: "dagre",
          fontFamily: "var(--font-sans), sans-serif",
        },
        errorComponent: DiagramError,
      }}
      className="assistant-reply min-w-0 text-[0.9375rem] leading-relaxed"
    >
      {children}
    </Streamdown>
  );
}
