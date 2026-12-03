/**
 * Phase 10 X9 — public API stubs (NO billing). `GET /api/v1/health` is unauthenticated;
 * everything else requires `Authorization: Bearer soc_...`. Stubs return shape + 501 where not yet wired.
 */

export const loader = async (_args: { request: Request }) => {
  return json({ status: "ok", api: "v1", ts: new Date().toISOString() }, 200);
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

