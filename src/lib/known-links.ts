import type { UIMessage } from "ai";

/**
 * Web addresses that came from the user or from a search, as opposed to ones
 * the assistant put together. Only these are read without asking: an address
 * it made up, on a page's instructions, could carry the user's data.
 */
export type KnownLinks = {
  add: (url: string) => void;
  has: (url: string) => boolean;
};

const LINK = /https?:\/\/[^\s<>"'`]+/gi;

function clean(url: string) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.href;
  } catch {
    return null;
  }
}

export function knownLinks(messages: UIMessage[]): KnownLinks {
  const seen = new Set<string>();
  const links: KnownLinks = {
    add: (url) => {
      const href = clean(url);
      if (href) seen.add(href);
    },
    has: (url) => {
      const href = clean(url);
      return href !== null && seen.has(href);
    },
  };
  for (const message of messages) {
    for (const part of message.parts) {
      if (message.role === "user" && part.type === "text") {
        for (const [found] of part.text.matchAll(LINK)) {
          links.add(found);
          // "(see https://example.com/a)." ends in punctuation of the text.
          links.add(found.replace(/[)\].,;:!?]+$/, ""));
        }
      }
      if (part.type === "tool-web_search" && "output" in part) {
        const { results } = (part.output ?? {}) as {
          results?: { url?: unknown }[];
        };
        for (const result of Array.isArray(results) ? results : []) {
          if (typeof result?.url === "string") links.add(result.url);
        }
      }
    }
  }
  return links;
}
