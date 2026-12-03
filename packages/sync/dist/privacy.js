/** Dispatch a verified privacy/uninstall webhook. Never throws on already-redacted data. */
export async function handlePrivacyWebhook(ctx, hooks) {
    switch (ctx.topic) {
        case "customers/data_request": {
            const customerId = extractCustomerId(ctx.rawBody);
            await hooks.onCustomerDataRequest(ctx, customerId);
            return { topic: ctx.topic, accepted: true, action: "recorded data request" };
        }
        case "customers/redact": {
            const customerId = extractCustomerId(ctx.rawBody);
            await hooks.onCustomerRedact(ctx, customerId);
            return { topic: ctx.topic, accepted: true, action: "redacted customer" };
        }
        case "shop/redact": {
            await hooks.onShopRedact(ctx);
            return { topic: ctx.topic, accepted: true, action: "redacted shop" };
        }
        case "app/uninstalled": {
            await hooks.onAppUninstalled(ctx);
            return { topic: ctx.topic, accepted: true, action: "uninstalled + cleaned up" };
        }
        default:
            return { topic: ctx.topic, accepted: true, action: "noop" };
    }
}
function extractCustomerId(rawBody) {
    try {
        const parsed = JSON.parse(rawBody);
        const id = parsed.customer?.id ?? parsed.customer_id;
        return id === undefined || id === null ? null : String(id);
    }
    catch {
        return null;
    }
}
/** In-memory no-op hooks for stubs/tests; real persistence injected in Phase 11. */
export function noopPrivacyHooks() {
    return {
        onCustomerDataRequest: async () => { },
        onCustomerRedact: async () => { },
        onShopRedact: async () => { },
        onAppUninstalled: async () => { },
    };
}
//# sourceMappingURL=privacy.js.map