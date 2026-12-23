import { decryptStringWith, encryptStringWith } from "../lib/secretbox";

/**
 * Deep copy of a jsonb value in which every string under a key ending in
 * `Encrypted` is opened with `from` and re-sealed with `to`. Null and absent
 * values stay as they are. A value that does not open under `from` throws
 * `SecretboxDecryptError`.
 */
export function resealSecrets(
  value: unknown,
  from: Buffer,
  to: Buffer,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => resealSecrets(item, from, to));
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(value)) {
      out[key] =
        key.endsWith("Encrypted") && typeof field === "string"
          ? encryptStringWith(to, decryptStringWith(from, field))
          : resealSecrets(field, from, to);
    }
    return out;
  }
  return value;
}
