/** App-owned metafield values use namespace $app (custom-data best practice; shopify.dev custom-data). */
export const APP_METAFIELD_NAMESPACE = "$app";
const METAFIELDS_SET = `#graphql
mutation SetConnectorMetafields($metafields: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $metafields) {
    metafields { id key namespace }
    userErrors { field message code }
  }
}`;
function planMetafieldWrites(payload) {
    if (payload.direction === "odoo_to_shopify") {
        return [
            {
                system: "shopify",
                action: "metafieldsSet",
                summary: `Set ${payload.values.length} metafield(s) namespace=${APP_METAFIELD_NAMESPACE}`,
            },
        ];
    }
    return payload.values.map((v) => ({
        system: "odoo",
        action: "write",
        model: v.odooModel ?? "product.template",
        summary: `Write ${v.odooField ?? v.key} on ${v.odooModel ?? "product.template"}/${v.odooId ?? "?"}`,
    }));
}
export const metafieldHandler = {
    entityType: "metafield",
    async handle(ctx, payload) {
        const settings = ctx.settings.metafield;
        if (!settings.enabled || settings.direction === "disabled") {
            return {
                ok: true,
                entityType: "metafield",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                skipped: true,
                skipReason: "metafield sync disabled",
            };
        }
        if (!payload.values.length) {
            return {
                ok: false,
                entityType: "metafield",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                errors: ["No metafield values"],
            };
        }
        const planned = planMetafieldWrites(payload);
        if (ctx.dryRun) {
            return { ok: true, entityType: "metafield", dryRun: true, writesPlanned: planned, writesApplied: 0 };
        }
        let writesApplied = 0;
        if (payload.direction === "odoo_to_shopify") {
            const metafields = payload.values.map((v) => ({
                ownerId: v.ownerId,
                key: v.key,
                value: v.value,
                // App-owned `$app` namespace by default; explicit merchant namespace only when mapped.
                namespace: v.namespace ?? APP_METAFIELD_NAMESPACE,
                type: v.type ?? "single_line_text_field",
            }));
            const res = await ctx.shopify.graphql(METAFIELDS_SET, { metafields });
            if (res.userErrors.length) {
                return {
                    ok: false,
                    entityType: "metafield",
                    dryRun: false,
                    writesPlanned: planned,
                    writesApplied: 0,
                    errors: res.userErrors.map((e) => e.message),
                };
            }
            writesApplied = metafields.length;
        }
        else {
            for (const v of payload.values) {
                if (!v.odooId || !v.odooField) {
                    ctx.log("warn", "skip metafield→odoo missing odooId/field", { key: v.key });
                    continue;
                }
                await ctx.odoo.write(v.odooModel ?? "product.template", [v.odooId], { [v.odooField]: v.value });
                writesApplied += 1;
            }
        }
        return { ok: true, entityType: "metafield", dryRun: false, writesPlanned: planned, writesApplied };
    },
};
//# sourceMappingURL=metafields.js.map