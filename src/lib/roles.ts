/** Admin plugin roles are a comma-separated list. */
export function hasRole(role: string | null | undefined, wanted: string) {
  return (role ?? "").split(",").some((part) => part.trim() === wanted);
}
