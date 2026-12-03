import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Json2Transport } from "./json2-transport.js";
/** Capture POSTed JSON bodies; respond 200 `{}`. */
function stubFetch() {
    const bodies = [];
    const urls = [];
    vi.stubGlobal("fetch", async (url, init) => {
        urls.push(String(url));
        if (init?.body)
            bodies.push(JSON.parse(init.body));
        return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    });
    return { bodies, urls };
}
describe("Json2Transport (Odoo 19 JSON-2)", () => {
    beforeEach(() => {
        stubFetch();
        // Phase 11 SSRF: this unit test stubs `fetch` (no real network) with a placeholder host;
        // opt out of SSRF for the test. SSRF itself is covered in ssrf.test.ts.
        vi.stubEnv("ODOO_ALLOW_PRIVATE_NETWORKS", "1");
        vi.stubEnv("ODOO_ALLOW_INSECURE_HTTP", "1");
    });
    afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
    const t = () => new Json2Transport({ url: "http://odoo", db: "d", username: "u", apiKey: "k" });
    it("write binds ids + vals (not flattened keys)", async () => {
        const cap = stubFetch();
        await t().write("stock.quant", [7], { quantity: 3 });
        expect(cap.urls[0]).toContain("/json/2/stock.quant/write");
        expect(cap.bodies[0]).toMatchObject({ ids: [7], vals: { quantity: 3 } });
    });
    it("write preserves extra kwargs alongside vals", async () => {
        const cap = stubFetch();
        await t().write("res.partner", [1, 2], { active: false }, { context: { lang: "en_US" } });
        expect(cap.bodies[0]).toMatchObject({ ids: [1, 2], vals: { active: false }, context: { lang: "en_US" } });
    });
    it("create binds vals_list", async () => {
        const cap = stubFetch();
        await t().create("res.partner", { name: "A" });
        expect(cap.urls[0]).toContain("/json/2/res.partner/create");
        expect(cap.bodies[0]).toMatchObject({ vals_list: [{ name: "A" }] });
    });
    it("callMethod routes numeric id lists to `ids`", async () => {
        const cap = stubFetch();
        await t().callMethod("sale.order", "action_confirm", [[42]]);
        expect(cap.urls[0]).toContain("/json/2/sale.order/action_confirm");
        expect(cap.bodies[0]).toMatchObject({ ids: [42] });
    });
    it("executeKw write maps vals; executeKw create maps vals_list", async () => {
        const cap = stubFetch();
        await t().executeKw("stock.quant", "write", [[1], { quantity: 5 }]);
        await t().executeKw("res.partner", "create", [{ name: "B" }]);
        expect(cap.bodies[0]).toMatchObject({ ids: [1], vals: { quantity: 5 } });
        expect(cap.bodies[1]).toMatchObject({ vals_list: [{ name: "B" }] });
    });
});
//# sourceMappingURL=json2-transport.test.js.map