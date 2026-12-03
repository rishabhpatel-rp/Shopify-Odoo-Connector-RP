import prisma from "../db.server";
import { requireApiKey, ApiKeyError } from "../api-key-auth.server";

/**
 * Phase 10 X9 public API stub — GET /api/v1/status. Requires API key (scope read).
 * NO billing. Multi-tenant: only this shop's data.
 */
export const loader = async ({ request }: { request: Request }): Promise<Response> => {
  try {
    const key = await requireApiKey(request, { requiredScope: "read" });
    const shopId = key.shopId;
    const [pending, failed, links] = await Promise.all([
      prisma.syncJob.count({ where: { shopId, status: "pending" } }),
      prisma.syncJob.count({ where: { shopId, status: "failed" } }),
      prisma.entityLink.count({ where: { shopId } }),
    ]);
    return json({
      shopId,
      status: "ok",
      queue: { pending, failed },
      entityLinks: links,
      // no billing; app is totally free (D-011)
      billing: null,
    }, 200);
  } catch (err) {
    if (err instanceof ApiKeyError) return json({ error: err.message, failure: err.failure }, err.httpStatus);
    return json({ error: "E_API_INTERNAL" }, 500);
  }
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
