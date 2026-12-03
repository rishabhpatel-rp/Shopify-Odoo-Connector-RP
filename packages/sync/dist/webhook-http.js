/** Map intake result to an HTTP Response (Phase-1 webhook routes / tests). */
export function webhookAcceptanceToResponse(result) {
    if (!result.ok) {
        return new Response(result.reason, { status: result.status });
    }
    // 200 fast — Shopify retries on non-2xx; duplicates still 200.
    return new Response(null, { status: 200 });
}
//# sourceMappingURL=webhook-http.js.map