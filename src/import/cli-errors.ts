// Formats a failure for the import CLI without leaking row data. A drizzle
// DrizzleQueryError message embeds `params:` (emails, password hashes, sealed
// keys), so only the underlying driver error is described.

const PG_FIELDS = ["code", "constraint", "table"] as const;

function isDrizzleQueryError(error: Error): boolean {
  return (
    error.name === "DrizzleQueryError" ||
    ("params" in error && "query" in error)
  );
}

export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "unexpected error";
  if (!isDrizzleQueryError(error)) return error.message;
  const cause = error.cause;
  if (!(cause instanceof Error)) return "database query failed";
  const details = PG_FIELDS.flatMap((field) => {
    const value = (cause as unknown as Record<string, unknown>)[field];
    return typeof value === "string" && value ? [`${field}=${value}`] : [];
  });
  return details.length
    ? `${cause.message} (${details.join(", ")})`
    : cause.message;
}
