import { describe, expect, it } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { appMetaobjectType, metaobjectHandler } from "./metaobjects.js";
describe("metaobjectHandler", () => {
    it("prefixes app type", () => {
        expect(appMetaobjectType("author")).toBe("$app:author");
        expect(appMetaobjectType("$app:author")).toBe("$app:author");
    });
    it("dry-run when enabled", async () => {
        const ctx = mockHandlerContext({
            dryRun: true,
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                metaobject: { ...DEFAULT_SYNC_SETTINGS.metaobject, enabled: true },
            },
        });
        const result = await metaobjectHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            type: "author",
            handle: "jane",
            fields: { name: "Jane" },
        });
        expect(result.ok).toBe(true);
        expect(result.writesPlanned[0]?.action).toBe("metaobjectUpsert");
    });
});
//# sourceMappingURL=metaobjects.test.js.map