import { getObject } from "@/lib/storage";

const PREFIXES = ["avatars/", "images/"];

const IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/**
 * Streams stored avatars and assistant images from the private bucket. Keys
 * carry a random UUID, so links can't be guessed; only these prefixes are
 * reachable.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/files/[...key]">,
) {
  const key = (await params).key.join("/");
  if (!PREFIXES.some((p) => key.startsWith(p)) || key.includes("..")) {
    return new Response("Not found", { status: 404 });
  }

  const object = await getObject(key);
  if (!object || !IMAGES.has(object.contentType)) {
    return new Response("Not found", { status: 404 });
  }
  const name = key.split("/").pop() ?? "file";

  return new Response(object.body, {
    headers: {
      "Content-Type": object.contentType,
      ...(object.contentLength
        ? { "Content-Length": String(object.contentLength) }
        : {}),
      ...(object.etag ? { ETag: object.etag } : {}),
      // Each upload gets a new key, so a URL's bytes never change.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${name.replace(/"/g, "")}"`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
