import { describe, expect, it } from "vitest";
import { shopifySyncPortFromAdmin, odooSyncPortFromTransport } from "./ports.js";
describe("odooSyncPortFromTransport", () => {
    it("create unwraps single id; write/searchRead passthrough", async () => {
        const calls = [];
        const transport = {
            searchRead: async () => [{ id: 1 }],
            create: async () => [5],
            write: async () => true,
        };
        const port = odooSyncPortFromTransport(transport);
        expect(await port.create("res.partner", {})).toBe(5);
        expect(await port.searchRead("res.partner", [], ["id"])).toEqual([{ id: 1 }]);
        expect(await port.write("res.partner", [1], {})).toBe(true);
        void calls;
    });
    it("create scalar id", async () => {
        const port = odooSyncPortFromTransport({ create: async () => 9 });
        expect(await port.create("x", {})).toBe(9);
    });
});
describe("shopifySyncPortFromAdmin", () => {
    it("maps data + userErrors + top-level errors", async () => {
        const admin = {
            graphql: async () => new Response(JSON.stringify({ data: { productSet: { userErrors: [{ message: "bad" }] } }, errors: [{ message: "oops" }] }), { status: 200 }),
        };
        const port = shopifySyncPortFromAdmin(admin);
        const r = await port.graphql("mutation{}");
        expect(r.userErrors.map((e) => e.message)).toEqual(["oops", "bad"]);
    });
    it("clean response → no userErrors", async () => {
        const admin = { graphql: async () => new Response(JSON.stringify({ data: { ok: true } }), { status: 200 }) };
        const r = await shopifySyncPortFromAdmin(admin).graphql("query{}");
        expect(r.userErrors).toEqual([]);
        expect(r.data.ok).toBe(true);
    });
});
//# sourceMappingURL=ports.test.js.map