import { describe, expect, it } from "vitest";
import { buildMetafieldScheduleJob, buildMetaobjectScheduleJob, appOwnedSyncedAtValue, APP_METAFIELD_NAMESPACE, APP_METAFIELD_ODOO_SYNCED_AT } from "./metafield-jobs.js";
describe("Wave E4 metafield/metaobject schedule jobs", () => {
    it("builds a metafield schedule job with $app namespace preserved", () => {
        const v = appOwnedSyncedAtValue("gid://shopify/Product/1", "2026-12-03T00:00:00.000Z");
        expect(v.namespace).toBe(APP_METAFIELD_NAMESPACE);
        expect(v.key).toBe(APP_METAFIELD_ODOO_SYNCED_AT);
        const job = buildMetafieldScheduleJob({ direction: "odoo_to_shopify", values: [v], entityId: "gid://shopify/Product/1" });
        expect(job.entityType).toBe("metafield");
        expect(job.source).toBe("schedule");
        expect(job.payload.values).toHaveLength(1);
    });
    it("builds a metaobject schedule job with $app:type", () => {
        const job = buildMetaobjectScheduleJob({ payload: { direction: "odoo_to_shopify", type: "odoo_sync_record", handle: "h", fields: { handle: "h" } } });
        expect(job.entityType).toBe("metaobject");
        expect(job.payload.type).toBe("$app:odoo_sync_record");
        expect(job.entityId).toBe("$app:odoo_sync_record/h");
    });
});
//# sourceMappingURL=metafield-jobs.test.js.map