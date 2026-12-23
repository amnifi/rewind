import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivateAddress } from "@/lib/network-address";
import { outboundFetch } from "@/lib/outbound";

/**
 * Server-only: reads a public web page as plain text for the assistant.
 * The URL comes from the model, so anything that resolves to this machine
 * or a private network is refused, and every redirect is checked again. The
 * fetch checks the address it really connects to as well, since a name can
 * resolve differently a moment later.
 */

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;
const TEXT_MAX = 40_000;

export class WebPageError extends Error {}

async function assertPublic(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new WebPageError("Only http and https pages can be read.");
  }
  if (url.username || url.password) {
    throw new WebPageError("Links with credentials can't be read.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : await lookup(host, { all: true, verbatim: true })
        .then((list) => list.map((entry) => entry.address))
        .catch(() => {
          throw new WebPageError(`Couldn't find ${host}.`);
        });
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new WebPageError("That address isn't a public web page.");
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n)
        : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** HTML down to readable text, keeping line breaks between blocks. */
function htmlToText(html: string): { title: string | null; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const body =
    /<(main|article)[^>]*>([\s\S]*?)<\/\1>/i.exec(html)?.[2] ??
    /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ??
    html;
  const text = body
    .replace(
      /<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)[^>]*>/gi,
      "\n",
    )
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ");
  return {
    title: title ? decodeEntities(title).replace(/\s+/g, " ").trim() : null,
    text: decodeEntities(text)
      .replace(/[ \t\f\v\r]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  };
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
}

export type WebPage = {
  url: string;
  title: string | null;
  text: string;
  truncated: boolean;
};

export async function readWebPage(address: string): Promise<WebPage> {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new WebPageError("That isn't a valid link.");
  }

  let response: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    try {
      response = await outboundFetch("public")(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
        headers: {
          Accept: "text/html,text/plain;q=0.9,*/*;q=0.1",
          "User-Agent": "NotesAssistant/1.0 (+reads pages a user asked about)",
        },
      });
    } catch (error) {
      throw new WebPageError(
        error instanceof Error && error.name === "TimeoutError"
          ? "The page took too long to load."
          : "The page couldn't be reached.",
      );
    }
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      url = new URL(location, url);
      response = null;
      continue;
    }
    break;
  }
  if (!response) throw new WebPageError("The page redirected too many times.");
  if (!response.ok) {
    throw new WebPageError(`The page answered ${response.status}.`);
  }

  const type = response.headers.get("content-type") ?? "";
  if (!/text\/html|text\/plain|application\/xhtml/i.test(type)) {
    throw new WebPageError("That link isn't a readable page.");
  }
  const raw = await readCapped(response);
  const page = /text\/plain/i.test(type)
    ? { title: null, text: raw.trim() }
    : htmlToText(raw);
  return {
    url: url.toString(),
    title: page.title,
    text: page.text.slice(0, TEXT_MAX),
    truncated: page.text.length > TEXT_MAX,
  };
}
