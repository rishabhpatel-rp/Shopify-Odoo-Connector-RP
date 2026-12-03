import { requireApiKey, ApiKeyError } from "../api-key-auth.server";

/**
 * Phase 10 X9 public API stub — outgoing webhooks (subscribe/manage). NOT yet wired (stub).
 * API key required; no billing. Returns 501 with shape.
 */
export const loader = async ({ request }: { request: Request }): Promise<Response> => {
  try {
    await requireApiKey(request, { requiredScope: "read" });
    return json({ error: "E_NOT_IMPLEMENTED", stub: true, feature: "outgoing_webhooks", message: "Public outgoing-webhook subscriptions are a stub; internal webhooks still work." }, 501);
  } catch (err) {
    if (err instanceof ApiKeyError) return json({ error: err.message, failure: err.failure }, err.httpStatus);
    return json({ error: "E_API_INTERNAL" }, 500);
  }
};

export const action = async ({ request }: { request: Request }): Promise<Response> => {
  try {
    await requireApiKey(request, { requiredScope: "write" });
    return json({ error: "E_NOT_IMPLEMENTED", stub: true, feature: "outgoing_webhooks" }, 501);
  } catch (err) {
    if (err instanceof ApiKeyError) return json({ error: err.message, failure: err.failure }, err.httpStatus);
    return json({ error: "E_API_INTERNAL" }, 500);
  }
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
