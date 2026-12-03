import { describe, expect, it } from "vitest";
import { isShopifyPlus, plusGateError, requiresPlus } from "./plans.js";
describe("plans / requiresPlus", () => {
    it("detects Plus", () => {
        expect(isShopifyPlus({ shopifyPlus: true })).toBe(true);
        expect(isShopifyPlus({ shopifyPlus: false })).toBe(false);
        expect(isShopifyPlus(null)).toBe(false);
    });
    it("gates B2B behind Plus", () => {
        expect(requiresPlus({ shopifyPlus: true }, "b2b_companies")).toBe(true);
        expect(requiresPlus({ shopifyPlus: false }, "b2b_companies")).toBe(false);
        expect(plusGateError("b2b_companies").code).toBe("E_PLUS_REQUIRED");
    });
});
//# sourceMappingURL=plans.test.js.map