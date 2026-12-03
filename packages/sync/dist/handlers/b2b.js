import { plusGateError, requiresPlus } from "@shopify-odoo/shopify-client";
/** Validated Admin API 2026-10 query: companies + locations (requires read_companies; shop must have B2B/Plus). */
const COMPANIES_QUERY = `#graphql
query Companies($first: Int!) {
  companies(first: $first) {
    nodes {
      id
      name
      externalId
      locations(first: 50) {
        nodes { id name shippingAddress { address1 address2 city province zip country } }
      }
    }
  }
}`;
/** Resolve ISO country code → Odoo res.country id (no invented mapping; null when unknown). */
async function resolveCountryId(ctx, code) {
    if (!code)
        return null;
    const rows = await ctx.odoo.searchRead("res.country", [["code", "=", code.toUpperCase()]], ["id"], 1);
    const id = rows[0]?.["id"];
    return typeof id === "number" ? id : null;
}
export const b2bHandler = {
    entityType: "b2b_company",
    async handle(ctx, payload) {
        const settings = ctx.settings.b2b;
        if (!settings.enabled || settings.direction === "disabled") {
            return {
                ok: true,
                entityType: "b2b_company",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                skipped: true,
                skipReason: "b2b sync disabled",
            };
        }
        // Wave E5 Plus gate (requiresPlus; read_companies/write_companies scopes + Shopify B2B).
        if (!requiresPlus(payload.shopPlan, "b2b_companies")) {
            const err = plusGateError("b2b_companies");
            return {
                ok: false,
                entityType: "b2b_company",
                dryRun: ctx.dryRun,
                writesPlanned: [],
                writesApplied: 0,
                errors: [`${err.code}: ${err.message}`],
            };
        }
        const ref = payload.externalId ?? payload.companyGid;
        const locations = payload.locations ?? [];
        const planned = [
            { system: "odoo", action: "upsert", model: "res.partner", summary: `B2B company ${payload.name} → res.partner is_company ref=${ref}` },
            ...locations.map((l) => ({ system: "odoo", action: "upsert", model: "res.partner", summary: `Location ${l.name ?? l.id ?? "?"} → child partner parent` })),
        ];
        if (ctx.dryRun) {
            ctx.log("info", "b2b dry-run", { companyGid: payload.companyGid, locations: locations.length });
            return { ok: true, entityType: "b2b_company", dryRun: true, writesPlanned: planned, writesApplied: 0 };
        }
        // --- Upsert company partner (NOT a blind create; not bare res.partner-only). ---
        const existing = await ctx.odoo.searchRead("res.partner", [["ref", "=", ref], ["is_company", "=", true]], ["id"], 1);
        const existingId = typeof existing[0]?.["id"] === "number" ? existing[0]["id"] : null;
        const companyVals = { name: payload.name, is_company: true, ref };
        let partnerId;
        let writesApplied = 0;
        if (existingId != null) {
            await ctx.odoo.write("res.partner", [existingId], companyVals);
            partnerId = existingId;
        }
        else {
            partnerId = await ctx.odoo.create("res.partner", companyVals);
        }
        writesApplied += 1;
        // --- Sync company locations as child partners (not bare res.partner only). ---
        for (const loc of locations) {
            const locName = loc.name ?? `${payload.name} location`;
            const countryId = await resolveCountryId(ctx, loc.country);
            const locVals = {
                name: locName,
                parent_id: partnerId,
                is_company: false,
                type: "delivery",
                ...(loc.address1 ? { street: loc.address1 } : {}),
                ...(loc.address2 ? { street2: loc.address2 } : {}),
                ...(loc.city ? { city: loc.city } : {}),
                ...(loc.zip ? { zip: loc.zip } : {}),
                ...(countryId != null ? { country_id: countryId } : {}),
                ...(loc.id ? { ref: `${ref}:${loc.id}` } : {}),
            };
            // Drop undefined keys.
            for (const k of Object.keys(locVals))
                if (locVals[k] === undefined)
                    delete locVals[k];
            const existingLoc = await ctx.odoo.searchRead("res.partner", [["parent_id", "=", partnerId], ["name", "=", locName]], ["id"], 1);
            const existingLocId = typeof existingLoc[0]?.["id"] === "number" ? existingLoc[0]["id"] : null;
            if (existingLocId != null)
                await ctx.odoo.write("res.partner", [existingLocId], locVals);
            else
                await ctx.odoo.create("res.partner", locVals);
            writesApplied += 1;
        }
        return {
            ok: true,
            entityType: "b2b_company",
            dryRun: false,
            writesPlanned: planned,
            writesApplied,
            ownershipHash: `partner:${partnerId}`,
        };
    },
};
/** Validated Admin API 2026-10 query string (companies + locations). */
export function companiesQuery() {
    return COMPANIES_QUERY;
}
//# sourceMappingURL=b2b.js.map