/** Next's JS client tags action POSTs with the deployment of the loaded page.
 * Legacy tabs predate this header. Leave regular forms and dev traffic alone. */
export function staleAction(request: Request, version: string | undefined) {
  return Boolean(
    version &&
      version !== "dev" &&
      request.method === "POST" &&
      request.headers.has("next-action") &&
      request.headers.get("x-deployment-id") !== version,
  );
}
