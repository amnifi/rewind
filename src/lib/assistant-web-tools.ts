import { tool } from "ai";
import { z } from "zod";
import { PLAN_TOOL } from "@/lib/assistant-tool-names";
import type { KnownLinks } from "@/lib/known-links";
import { readWebPage, WebPageError } from "@/lib/web-page";
import {
  SEARCH_CATEGORIES,
  SEARCH_TIME_RANGES,
  searchWeb,
  WebSearchError,
  type WebSearchTarget,
} from "@/lib/web-search";

/**
 * Server-only: search through the user's own SearXNG and read the pages it
 * finds. Offered only when the user turned web search on for the chat.
 * Results are added to `links`, whose pages read without asking first.
 */
export function webTools(target: WebSearchTarget, links?: KnownLinks) {
  return {
    web_search: tool({
      description:
        "Search the web. Returns results with title, url, snippet and date. Use for anything current or not in the user's revisions.",
      inputSchema: z.object({
        query: z.string().min(1).max(300),
        categories: z.array(z.enum(SEARCH_CATEGORIES)).max(4).optional(),
        timeRange: z.enum(SEARCH_TIME_RANGES).optional(),
      }),
      execute: async ({ query, categories, timeRange }) => {
        try {
          const answer = await searchWeb(target, {
            query,
            categories,
            timeRange,
          });
          for (const { url } of answer.results) links?.add(url);
          return answer;
        } catch (error) {
          if (error instanceof WebSearchError) return { error: error.message };
          throw error;
        }
      },
    }),

    read_page: tool({
      description:
        "Read a public web page as plain text, e.g. a search result worth more than its snippet.",
      inputSchema: z.object({ url: z.string().url().max(2000) }),
      execute: async ({ url }) => {
        try {
          return await readWebPage(url);
        } catch (error) {
          if (error instanceof WebPageError) return { error: error.message };
          throw error;
        }
      },
    }),
  };
}

/**
 * The assistant's checklist for a request of several steps. Nothing runs on
 * the server: the panel draws the latest call as the plan.
 */
export function planTools() {
  return {
    [PLAN_TOOL]: tool({
      description:
        "Show the user a checklist for a request with three or more steps. Call it first with every step pending, then again each time a step starts or finishes, sending the whole list. Skip it for simple requests.",
      inputSchema: z.object({
        title: z.string().min(1).max(80).describe("What the plan is for."),
        steps: z
          .array(
            z.object({
              text: z.string().min(1).max(160),
              status: z.enum(["pending", "in_progress", "done"]),
            }),
          )
          .min(1)
          .max(12),
      }),
      execute: async ({ steps }) => ({
        done: steps.filter((step) => step.status === "done").length,
        total: steps.length,
      }),
    }),
  };
}
