/**
 * R11: Odoo `write_date` polling. `write_date` is Odoo server-local naive UTC in
 * `"YYYY-MM-DD HH:MM:SS"`. We send `sinceIso` converted to that shape; callers
 * should persist `lastPolledWriteDate` per `(shopId, model)`.
 */
export function odooWriteDateSince(sinceIso) {
    // Odoo expects "YYYY-MM-DD HH:MM:SS" (no timezone). Convert UTC ISO.
    const d = new Date(sinceIso);
    if (Number.isNaN(d.getTime()))
        return sinceIso;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
/** Poll a model for rows changed since `sinceIso`. `write_date` cursor + reconciliation hook. */
export async function pollOdooWriteDate(odoo, model, sinceIso, fields, limit = 100) {
    const since = odooWriteDateSince(sinceIso);
    const fieldsWithWd = fields.includes("write_date") ? fields : [...fields, "write_date"];
    const records = await odoo.searchRead(model, [["write_date", ">=", since]], fieldsWithWd, limit);
    let lastWriteDate = null;
    for (const r of records) {
        const wd = r["write_date"];
        if (typeof wd === "string" && (lastWriteDate === null || wd > lastWriteDate))
            lastWriteDate = wd;
    }
    return { records, lastWriteDate };
}
/** R11 reconciliation: return changed records for re-sync (caller dispatches idempotent jobs). */
export async function reconcileOdooWriteDate(odoo, model, sinceIso, fields, limit = 100) {
    return pollOdooWriteDate(odoo, model, sinceIso, fields, limit);
}
//# sourceMappingURL=odoo-reconciliation.js.map