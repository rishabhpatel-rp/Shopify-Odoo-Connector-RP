import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { OdooSyncPort } from "./handlers/types.js";
/**
 * R11: Odoo `write_date` polling. `write_date` is Odoo server-local naive UTC in
 * `"YYYY-MM-DD HH:MM:SS"`. We send `sinceIso` converted to that shape; callers
 * should persist `lastPolledWriteDate` per `(shopId, model)`.
 */
export declare function odooWriteDateSince(sinceIso: string): string;
export interface OdooPollResult {
    records: OdooRecord[];
    /** newest `write_date` seen; persist as next `since`. */
    lastWriteDate: string | null;
}
/** Poll a model for rows changed since `sinceIso`. `write_date` cursor + reconciliation hook. */
export declare function pollOdooWriteDate(odoo: OdooSyncPort, model: string, sinceIso: string, fields: string[], limit?: number): Promise<OdooPollResult>;
/** R11 reconciliation: return changed records for re-sync (caller dispatches idempotent jobs). */
export declare function reconcileOdooWriteDate(odoo: OdooSyncPort, model: string, sinceIso: string, fields: string[], limit?: number): Promise<OdooPollResult>;
//# sourceMappingURL=odoo-reconciliation.d.ts.map