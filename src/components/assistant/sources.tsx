"use client";

import { getToolName, isTextUIPart, isToolUIPart, type UIMessage } from "ai";
import { ArrowUpRightIcon, GlobeIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";

export type Source = { url: string; title: string };

function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Without a trailing slash or fragment, so cited and listed URLs match. */
function normalize(url: string) {
  return url.replace(/#.*$/, "").replace(/\/+$/, "");
}

/**
 * The web pages a reply drew on: pages it read in full, then search results
 * its text links to. Results it only skimmed stay out.
 */
export function messageSources(message: UIMessage): Source[] {
  const text = message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("\n");
  const cited = new Set(
    [...text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) =>
      normalize(m[1]),
    ),
  );
  const found = new Map<string, Source>();
  for (const part of message.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available") continue;
    const name = getToolName(part);
    const output = part.output as {
      url?: unknown;
      title?: unknown;
      results?: { url?: unknown; title?: unknown }[];
    } | null;
    if (name === "read_page" && typeof output?.url === "string") {
      found.set(normalize(output.url), {
        url: output.url,
        title: typeof output.title === "string" ? output.title : "",
      });
    }
    if (name === "web_search" && Array.isArray(output?.results)) {
      for (const result of output.results) {
        if (typeof result.url !== "string") continue;
        const key = normalize(result.url);
        if (cited.has(key) && !found.has(key)) {
          found.set(key, {
            url: result.url,
            title: typeof result.title === "string" ? result.title : "",
          });
        }
      }
    }
  }
  return [...found.values()];
}

/** A listed source after the link that cites it; hover shows its title. */
function InlineCitation({ source }: { source: Source }) {
  const host = hostname(source.url);
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={10}
        closeDelay={100}
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative mx-1 inline-flex h-5 items-center rounded-full after:absolute after:-inset-y-2.5 after:inset-x-0 md:after:hidden bg-primary/10 px-2 align-middle text-xs font-bold text-primary no-underline ring-1 ring-primary/20 transition-colors outline-none ring-inset hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {host}
        <span className="sr-only"> (opens in a new tab)</span>
      </HoverCardTrigger>
      <HoverCardContent className="flex flex-col gap-1">
        <p className="font-bold">{source.title || host}</p>
        <p className="truncate text-xs text-muted-foreground">{host}</p>
      </HoverCardContent>
    </HoverCard>
  );
}

/**
 * Markdown links for a reply: app pages stay in the tab, the web opens a new
 * one, and a link to a listed source gets its citation.
 */
export function sourceLinks(sources: Source[]) {
  const byUrl = new Map(
    sources.map((source) => [normalize(source.url), source]),
  );
  return {
    a: ({ href, children }: ComponentProps<"a">) => {
      const className =
        "wrap-anywhere font-semibold text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary";
      // `//host` is another site, not a page of this app.
      if (href?.startsWith("/") && !href.startsWith("//")) {
        return (
          <Link href={href} className={className}>
            {children}
          </Link>
        );
      }
      const source = href ? byUrl.get(normalize(href)) : undefined;
      return (
        <>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={className}
          >
            {children}
          </a>
          {source ? <InlineCitation source={source} /> : null}
        </>
      );
    },
  };
}

/** The pages a reply drew on, folded under one line. */
export function SourceList({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger className="min-h-10 md:min-h-0">
          <TraceLine>
            <TraceIcon className="size-6 rounded-full bg-primary/10 text-primary [&_svg]:size-3.5">
              <GlobeIcon />
            </TraceIcon>
            <TraceTitle className="font-semibold tabular-nums">
              Used {sources.length}{" "}
              {sources.length === 1 ? "source" : "sources"}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Trace>
            {sources.map((source) => (
              <a
                key={source.url}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-10 items-center md:min-h-0"
              >
                <TraceLine>
                  <TraceIcon className="text-primary">
                    <GlobeIcon />
                  </TraceIcon>
                  <TraceTitle>
                    {source.title || hostname(source.url)}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </TraceTitle>
                  <TraceIcon>
                    <ArrowUpRightIcon />
                  </TraceIcon>
                </TraceLine>
              </a>
            ))}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
