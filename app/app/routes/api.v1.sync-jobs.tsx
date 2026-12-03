import prisma from "../db.server";
import { requireApiKey, ApiKeyError } from "../api-key-auth.server";

/** Phase 10 X9 public API stub — GET /api/v1/sync-jobs. Tenant-scoped; API key; no billing. */
export const loader = async ({ request }: { request: Request }): Promise<Response> => {
  try {
    const key = await requireApiKey(request, { requiredScope: "read" });
    const url = new URL(request.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50));
    const status = url.searchParams.get("status");
    const rows = await prisma.syncJob.findMany({
      where: { shopId: key.shopId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, entityType: true, entityId: true, direction: true, status: true, attempts: true, source: true, createdAt: true, finishedAt: true },
    });
    return json({ data: rows, count: rows.length, shopId: key.shopId }, 200);
  } catch (err) {
    if (err instanceof ApiKeyError) return json({ error: err.message, failure: err.failure }, err.httpStatus);
    return json({ error: "E_API_INTERNAL" }, 500);
  }
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
