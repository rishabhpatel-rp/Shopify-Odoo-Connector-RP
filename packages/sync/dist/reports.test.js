import { describe, expect, it } from "vitest";
import { syncJobsToCsv, syncLogsToCsv, entityLinksToCsv, conflictsToCsv, summarize, countBy, csvResponseHeaders, } from "./reports.js";
function job(over = {}) {
    return {
        id: "j1", shopId: "s.myshopify.com", entityType: "order", entityId: "gid://shopify/Order/1",
        direction: "shopify_to_odoo", status: "completed", attempts: 1, source: "webhook",
        createdAt: new Date("2026-12-01T00:00:00Z"), ...over,
    };
}
describe("CSV reports match DB counts", () => {
    it("syncJobsToCsv: one output row per input row + header", () => {
        const rows = [job(), job({ id: "j2", status: "failed" }), job({ id: "j3" })];
        const csv = syncJobsToCsv(rows);
        const lines = csv.trimEnd().split("\r\n");
        expect(lines).toHaveLength(rows.length + 1); // header + N
        expect(lines[0]).toContain("entityType");
        expect(lines.filter((l) => l.includes("j2"))).toHaveLength(1);
    });
    it("syncLogsToCsv renders empty jobId/entity and keeps message verbatim-escaped", () => {
        const rows = [
            { id: "l1", shopId: "s", level: "error", message: "failed, with comma", createdAt: "2026-12-01T00:00:00Z" },
        ];
        const csv = syncLogsToCsv(rows);
        expect(csv).toContain('"failed, with comma"');
        expect(csv.trimEnd().split("\r\n")).toHaveLength(2);
    });
    it("entityLinksToCsv preserves shopify↔odoo mapping columns", () => {
        const rows = [
            { id: "e1", shopId: "s", entityType: "product", shopifyId: "gid://shopify/Product/1", odooModel: "product.template", odooId: "5", status: "ok" },
        ];
        const csv = entityLinksToCsv(rows);
        expect(csv).toContain("product.template");
        expect(csv).toContain("gid://shopify/Product/1");
    });
    it("conflictsToCsv row count matches", () => {
        const csv = conflictsToCsv([
            { id: "c1", shopId: "s", entity: "product", field: "price", createdAt: "2026-12-01T00:00:00Z" },
        ]);
        expect(csv.trimEnd().split("\r\n")).toHaveLength(2);
    });
    it("summarize totals equal input length; countBy tallies", () => {
        const rows = [job(), job({ status: "failed" }), job({ status: "failed" })];
        const s = summarize(rows);
        expect(s.total).toBe(3);
        expect(s.byStatus['failed']).toBe(2);
        expect(countBy(rows, (r) => r.entityType)['order']).toBe(3);
    });
    it("csvResponseHeaders sanitizes filename", () => {
        const h = csvResponseHeaders("sync jobs/2026.csv");
        expect(h["content-type"]).toContain("text/csv");
        expect(h["content-disposition"]).toContain("sync_jobs_2026.csv");
    });
});
//# sourceMappingURL=reports.test.js.map