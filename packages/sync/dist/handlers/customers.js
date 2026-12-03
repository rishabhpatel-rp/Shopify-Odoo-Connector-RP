import { odooPartnerToShopifyCustomer } from "../mapping.js";
import { CUSTOMER_CREATE_MUTATION, CUSTOMER_UPDATE_MUTATION, customerInputFromView } from "../operations.js";
function partnerFromShopify(view) {
    const name = [view.firstName, view.lastName].filter(Boolean).join(" ").trim() || view.email || "Customer";
    const addr = view.address;
    return {
        name,
        email: view.email ?? false,
        phone: view.phone ?? addr?.phone ?? false,
        is_company: Boolean(view.company),
        customer_rank: 1,
        ...(addr?.address1 ? { street: addr.address1 } : {}),
        ...(addr?.address2 ? { street2: addr.address2 } : {}),
        ...(addr?.city ? { city: addr.city } : {}),
        ...(addr?.zip ? { zip: addr.zip } : {}),
        // country_id resolved at write time when code present (see applyCountry).
        ...(addr?.countryCode ? { x_country_code: addr.countryCode.toUpperCase() } : {}),
        ...(addr?.province ? { state_name: addr.province } : {}),
    };
}
/** Resolve res.country by ISO code; drop helper keys before write. */
async function applyCountry(ctx, values) {
    const code = values["x_country_code"];
    const province = values["state_name"];
    delete values["x_country_code"];
    delete values["state_name"];
    if (typeof code === "string" && code) {
        const rows = await ctx.odoo.searchRead("res.country", [["code", "=", code]], ["id"], 1);
        const id = rows[0]?.["id"];
        if (typeof id === "number") {
            values["country_id"] = id;
            if (typeof province === "string" && province) {
                const states = await ctx.odoo.searchRead("res.country.state", [["country_id", "=", id], "|", ["name", "=ilike", province], ["code", "=ilike", province]], ["id"], 1);
                const sid = states[0]?.["id"];
                if (typeof sid === "number")
                    values["state_id"] = sid;
            }
        }
    }
    return values;
}
function planCustomerWrites(payload, unmapped) {
    const planned = [];
    if (payload.direction === "odoo_to_shopify" && payload.odooPartner) {
        planned.push({
            system: "shopify",
            action: "customerCreate",
            model: "Customer",
            summary: `Upsert customer email=${String(payload.odooPartner["email"] ?? "")}`,
        });
    }
    if (payload.direction === "shopify_to_odoo" && payload.shopifyCustomer) {
        // Wave D3.4 delete safety: `customers/delete` archives a matched partner; NEVER creates; not subject to unmappedPolicy.
        if (payload.operation === "delete") {
            planned.push({ system: "odoo", action: "write", model: "res.partner", summary: `Archive partner for ${payload.shopifyCustomer.email ?? nameFromView(payload.shopifyCustomer)}` });
            return planned;
        }
        if (payload.shopifyCustomer.odooId == null && unmapped === "skip") {
            return [];
        }
        planned.push({
            system: "odoo",
            action: payload.shopifyCustomer.odooId == null ? "create" : "write",
            model: "res.partner",
            summary: `Partner for ${payload.shopifyCustomer.email ?? nameFromView(payload.shopifyCustomer)}`,
        });
    }
    return planned;
}
function nameFromView(view) {
    return [view.firstName, view.lastName].filter(Boolean).join(" ");
}
export const customerHandler = {
    entityType: "customer",
    async handle(ctx, payload) {
        const settings = ctx.settings.customer;
        if (!settings.enabled || settings.direction === "disabled") {
            return {
                ok: true,
                entityType: "customer",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                skipped: true,
                skipReason: "customer sync disabled",
            };
        }
        const planned = planCustomerWrites(payload, settings.unmappedPolicy);
        if (planned.length === 0) {
            const unmappedSkip = payload.direction === "shopify_to_odoo" &&
                payload.shopifyCustomer?.odooId == null &&
                settings.unmappedPolicy === "skip";
            if (unmappedSkip) {
                return {
                    ok: true,
                    entityType: "customer",
                    dryRun: ctx.dryRun,
                    writesPlanned: [],
                    writesApplied: 0,
                    skipped: true,
                    skipReason: "unmapped customer (skip policy)",
                };
            }
            return {
                ok: false,
                entityType: "customer",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                errors: ["Missing odooPartner or shopifyCustomer for direction"],
            };
        }
        if (ctx.dryRun) {
            return {
                ok: true,
                entityType: "customer",
                dryRun: true,
                writesPlanned: planned,
                writesApplied: 0,
            };
        }
        let writesApplied = 0;
        if (payload.direction === "odoo_to_shopify" && payload.odooPartner) {
            const view = odooPartnerToShopifyCustomer(payload.odooPartner);
            const existingGid = payload.shopifyCustomerGid ?? null;
            const input = customerInputFromView(view, existingGid);
            const result = await ctx.shopify.graphql(existingGid ? CUSTOMER_UPDATE_MUTATION : CUSTOMER_CREATE_MUTATION, { input });
            const errs = (result.data?.customerUpdate ?? result.data?.customerCreate)?.userErrors ?? [];
            if (errs.length > 0)
                throw new Error(`customer userErrors: ${errs.map((e) => e.message).join("; ")}`);
            writesApplied += 1;
        }
        if (payload.direction === "shopify_to_odoo" && payload.shopifyCustomer) {
            const values = await applyCountry(ctx, partnerFromShopify(payload.shopifyCustomer));
            // Wave D3.4 customers/delete → redact/archive partner; NEVER create.
            if (payload.operation === "delete") {
                const id = await resolvePartnerId(ctx, payload.shopifyCustomer);
                if (id != null) {
                    await ctx.odoo.write("res.partner", [id], { active: false });
                    writesApplied += 1;
                } // archive
                return { ok: true, entityType: "customer", dryRun: false, writesPlanned: planned, writesApplied };
            }
            // D3.1 match: link → email(ilike) → phone → create.
            const existingId = payload.shopifyCustomer.odooId ?? (await resolvePartnerId(ctx, payload.shopifyCustomer));
            if (existingId != null) {
                await ctx.odoo.write("res.partner", [existingId], values);
            }
            else {
                await ctx.odoo.create("res.partner", values);
            }
            writesApplied += 1;
        }
        return {
            ok: true,
            entityType: "customer",
            dryRun: false,
            writesPlanned: planned,
            writesApplied,
        };
    },
};
/** Wave D3: match res.partner by link → email(ilike) → phone. */
async function resolvePartnerId(ctx, view) {
    if (view.odooId != null)
        return view.odooId;
    if (view.email) {
        const r = await ctx.odoo.searchRead("res.partner", [["email", "=ilike", view.email]], ["id"], 1);
        const id = r[0]?.["id"];
        if (typeof id === "number")
            return id;
    }
    if (view.phone) {
        const r = await ctx.odoo.searchRead("res.partner", [["phone", "=", view.phone]], ["id"], 1);
        const id = r[0]?.["id"];
        if (typeof id === "number")
            return id;
    }
    return null;
}
//# sourceMappingURL=customers.js.map