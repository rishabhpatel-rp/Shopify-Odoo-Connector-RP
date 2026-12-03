/** App-owned metaobject type prefix from TOML `[metaobjects.app.*]` → `$app:type`. */
export function appMetaobjectType(typeKey) {
    if (typeKey.startsWith("$app:"))
        return typeKey;
    return `$app:${typeKey}`;
}
const METAOBJECT_UPSERT = `#graphql
mutation UpsertConnectorMetaobject($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
  metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
    metaobject { id handle type }
    userErrors { field message code }
  }
}`;
export const metaobjectHandler = {
    entityType: "metaobject",
    async handle(ctx, payload) {
        const settings = ctx.settings.metaobject;
        if (!settings.enabled || settings.direction === "disabled") {
            return {
                ok: true,
                entityType: "metaobject",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                skipped: true,
                skipReason: "metaobject sync disabled",
            };
        }
        const type = appMetaobjectType(payload.type);
        const planned = payload.direction === "odoo_to_shopify"
            ? [
                {
                    system: "shopify",
                    action: "metaobjectUpsert",
                    summary: `Upsert ${type}/${payload.handle}`,
                },
            ]
            : [
                {
                    system: "odoo",
                    action: "write",
                    model: payload.odooModel ?? "ir.model.data",
                    summary: `Mirror metaobject ${type}/${payload.handle} → Odoo`,
                },
            ];
        if (ctx.dryRun) {
            return { ok: true, entityType: "metaobject", dryRun: true, writesPlanned: planned, writesApplied: 0 };
        }
        if (payload.direction === "odoo_to_shopify") {
            const res = await ctx.shopify.graphql(METAOBJECT_UPSERT, {
                handle: { type, handle: payload.handle },
                metaobject: {
                    fields: Object.entries(payload.fields).map(([key, value]) => ({ key, value })),
                },
            });
            if (res.userErrors.length) {
                return {
                    ok: false,
                    entityType: "metaobject",
                    dryRun: false,
                    writesPlanned: planned,
                    writesApplied: 0,
                    errors: res.userErrors.map((e) => e.message),
                };
            }
            return { ok: true, entityType: "metaobject", dryRun: false, writesPlanned: planned, writesApplied: 1 };
        }
        if (!payload.odooId || !payload.odooModel) {
            return {
                ok: false,
                entityType: "metaobject",
                dryRun: false,
                writesPlanned: planned,
                writesApplied: 0,
                errors: ["shopify_to_odoo metaobject requires odooModel + odooId"],
            };
        }
        await ctx.odoo.write(payload.odooModel, [payload.odooId], payload.fields);
        return { ok: true, entityType: "metaobject", dryRun: false, writesPlanned: planned, writesApplied: 1 };
    },
};
//# sourceMappingURL=metaobjects.js.map