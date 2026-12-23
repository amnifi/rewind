const MAX = 60;

/**
 * A name someone typed, for an email sent on their behalf: one short line
 * that mail apps won't turn into a link. Otherwise an invitation could carry
 * any message, from the app's own address.
 */
export function mailName(name: string): string {
  const plain = name
    .replace(/[\s\p{Cc}\p{Cf}]+/gu, " ")
    .replace(/[./:@\\]+(?=\S)/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
  return plain.length > MAX ? `${plain.slice(0, MAX).trimEnd()}…` : plain;
}
