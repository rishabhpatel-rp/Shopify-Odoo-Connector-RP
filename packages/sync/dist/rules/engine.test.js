import { describe, expect, it } from "vitest";
import { evaluateRule, evaluateRules } from "./engine.js";
const order = { financialStatus: "paid", total: 150, customer: { tags: "vip" }, name: "O-100", lineItems: [] };
describe("Wave E2 rules engine", () => {
    it("and/or + ops", () => {
        expect(evaluateRule({ conditions: { and: [{ field: "financialStatus", op: "eq", value: "paid" }, { field: "total", op: "gt", value: 100 }] }, actions: [{ type: "sync" }] }, order).matched).toBe(true);
        expect(evaluateRule({ conditions: { or: [{ field: "financialStatus", op: "eq", value: "x" }, { field: "total", op: "gte", value: 150 }] }, actions: [] }, order).matched).toBe(true);
        expect(evaluateRule({ conditions: { not: { field: "financialStatus", op: "eq", value: "paid" } }, actions: [] }, order).matched).toBe(false);
        expect(evaluateRule({ conditions: { field: "name", op: "startsWith", value: "O-" }, actions: [] }, order).matched).toBe(true);
    });
    it("actions when matched", () => {
        const r = evaluateRule({ conditions: { field: "customer.tags", op: "contains", value: "vip" }, actions: [{ type: "set_team", teamId: 3 }, { type: "add_tag", tag: "vip" }] }, order);
        expect(r.matched).toBe(true);
        expect(r.actions.length).toBe(2);
    });
    it("skip wins; priority order", () => {
        const rules = [
            { conditions: { field: "total", op: "gt", value: 0 }, actions: [{ type: "sync" }], priority: 200 },
            { conditions: { field: "financialStatus", op: "eq", value: "paid" }, actions: [{ type: "skip" }], priority: 1 },
        ];
        expect(evaluateRules(rules, order)).toEqual([{ type: "skip" }]);
    });
    it("disabled ignored", () => {
        expect(evaluateRules([{ conditions: { field: "total", op: "gt", value: 0 }, actions: [{ type: "skip" }], enabled: false }], order)).toEqual([]);
    });
});
//# sourceMappingURL=engine.test.js.map