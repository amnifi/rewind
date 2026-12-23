/**
 * Content that makes the browser fetch something from another site as soon
 * as it's shown. The assistant reads pages other people wrote, and a hidden
 * instruction there could have it put what it knows of the user into such an
 * address, which sends it off without a click. So its replies load nothing
 * from outside.
 */

/** A file this app serves itself. */
export function isAppFile(src: unknown): src is string {
  return (
    typeof src === "string" &&
    /^\/api\/files\/[\w./%-]+$/.test(src) &&
    !src.includes("..")
  );
}

/**
 * Whether a Mermaid diagram could load something: image nodes, HTML labels
 * with media, styles with `url()`, or settings that bring their own styles.
 * A backslash other than a line break is refused too, since it can spell
 * any of these out of sight.
 */
export function diagramLoadsOutside(chart: string): boolean {
  return /%%\s*\{|\bimg\s*["']?\s*:|<\s*(?:img|image|picture|source|svg|video|audio|iframe|object|embed|link|style)\b|url\s*\(|@import|\bconfig\s*["']?\s*:|\\(?!n)/i.test(
    chart,
  );
}
