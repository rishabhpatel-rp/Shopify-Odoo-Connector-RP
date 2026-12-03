import { describe, expect, it } from "vitest";
import { majorFromVersionString, normalizeRpcVersion, normalizeWebVersion } from "./version.js";
describe("majorFromVersionString", () => {
    it("parses Odoo major versions", () => {
        expect(majorFromVersionString("16.0")).toBe(16);
        expect(majorFromVersionString("17.0+e")).toBe(17);
        expect(majorFromVersionString("18.0")).toBe(18);
        expect(majorFromVersionString("19.0")).toBe(19);
        expect(majorFromVersionString("saas~19")).toBe(19);
        expect(majorFromVersionString("garbage")).toBeNull();
        expect(majorFromVersionString("")).toBeNull();
    });
});
describe("normalizeRpcVersion", () => {
    it("maps Odoo 16 common.version shape", () => {
        const raw = { server_version: "16.0", server_version_info: [16, 0, 0, "final", 0], server_serie: "16.0", protocol_version: 1 };
        const v = normalizeRpcVersion(raw);
        expect(v.version).toBe("16.0");
        expect(v.major).toBe(16);
        expect(v.version_info).toEqual([16, 0, 0, "final", 0]);
    });
});
describe("normalizeWebVersion", () => {
    it("maps Odoo 19 /web/version shape", () => {
        const raw = { version_info: [19, 0, 0, "final", 0, ""], version: "19.0" };
        const v = normalizeWebVersion(raw);
        expect(v.version).toBe("19.0");
        expect(v.major).toBe(19);
    });
});
//# sourceMappingURL=version.test.js.map