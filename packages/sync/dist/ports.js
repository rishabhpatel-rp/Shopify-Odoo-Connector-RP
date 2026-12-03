/** Adapt a connected OdooTransport to the handler `OdooSyncPort`. */
export function odooSyncPortFromTransport(transport, odooMajorVersion, companyId) {
    return {
        ...(odooMajorVersion !== undefined ? { odooMajorVersion } : {}),
        ...(companyId !== undefined ? { companyId } : {}),
        async searchRead(model, domain, fields, limit) {
            return transport.searchRead(model, { domain: domain, fields, ...(limit !== undefined ? { limit } : {}) });
        },
        async create(model, values, kwargs) {
            const id = await transport.create(model, values, kwargs);
            return Array.isArray(id) ? id[0] : id;
        },
        async write(model, ids, values) {
            return transport.write(model, ids, values);
        },
        async callMethod(model, method, args, kwargs) {
            return transport.callMethod(model, method, args, kwargs);
        },
    };
}
/** Adapt a Shopify admin GraphQL client to handler `ShopifySyncPort`. */
export function shopifySyncPortFromAdmin(admin) {
    return {
        async graphql(query, variables) {
            const res = await admin.graphql(query, variables ? { variables } : undefined);
            const json = (await res.json());
            const topErrors = Array.isArray(json.errors)
                ? (json.errors).map((e) => ({ message: String(e.message ?? "error") }))
                : [];
            const userErrors = extractUserErrors(json.data);
            return { data: json.data, userErrors: [...topErrors, ...userErrors] };
        },
    };
}
function extractUserErrors(data) {
    if (!data || typeof data !== "object")
        return [];
    const out = [];
    const walk = (v) => {
        if (!v || typeof v !== "object")
            return;
        if (Array.isArray(v)) {
            v.forEach(walk);
            return;
        }
        for (const [k, val] of Object.entries(v)) {
            if (k === "userErrors" && Array.isArray(val)) {
                for (const e of val)
                    out.push({ message: String(e.message ?? "userError") });
            }
            else
                walk(val);
        }
    };
    walk(data);
    return out;
}
//# sourceMappingURL=ports.js.map