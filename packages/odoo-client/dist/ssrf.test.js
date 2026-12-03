import { describe, expect, it } from "vitest";
import { assertSafeOdooUrl, isBlockedIp, resolveAndAssertSafe, ssrfPolicyFromEnv } from "./ssrf.js";
const allowPrivate = { allowPrivateNetworks: true, allowInsecureHttp: true };
describe("isBlockedIp", () => {
    const blocked = [
        "127.0.0.1", "127.1.2.3", "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.1.1",
        "169.254.169.254", "169.254.1.1", "100.64.0.1", "100.127.255.255", "0.0.0.0", "0.1.2.3", "224.0.0.1", "239.1.1.1",
        "240.0.0.1", "255.255.255.255", "100.100.100.200", "192.0.0.192", "192.0.2.1", "198.51.100.1", "203.0.113.1",
        "::1", "::", "fe80::1", "fc00::1", "fd00::1", "fd00:ec2::254", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1",
        "::ffff:169.254.169.254", "64:ff9b::127.0.0.1", "2001:db8::1", "fe80::1%eth0",
    ];
    it.each(blocked)("blocks %s", (ip) => expect(isBlockedIp(ip)).toBe(true));
    const allowed = ["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.32.0.1", "11.0.0.1", "169.253.0.1", "100.63.0.1", "2606:4700:4700::1111", "2a00:1450:4001::1"];
    it.each(allowed)("allows %s", (ip) => expect(isBlockedIp(ip)).toBe(false));
    it("unknown → blocked (fail closed)", () => { expect(isBlockedIp("not-an-ip")).toBe(true); expect(isBlockedIp("")).toBe(true); });
});
describe("assertSafeOdooUrl", () => {
    it("requires HTTPS by default", () => {
        expect(() => assertSafeOdooUrl("http://odoo.example.com")).toThrow(/HTTPS|E_ODOO_SSRF_BLOCKED/);
        expect(() => assertSafeOdooUrl("https://odoo.example.com")).not.toThrow();
    });
    it("allows http when explicitly opted in", () => {
        expect(() => assertSafeOdooUrl("http://odoo.example.com", { allowInsecureHttp: true })).not.toThrow();
    });
    it("blocks dangerous schemes", () => {
        for (const u of ["file:///etc/passwd", "gopher://x", "ftp://x", "javascript:alert(1)", "data:text/plain,x", "ldap://x"]) {
            expect(() => assertSafeOdooUrl(u, allowPrivate)).toThrow(/E_ODOO_SSRF_BLOCKED/);
        }
    });
    it("blocks private/loopback/link-local/metadata IP literals", () => {
        for (const u of ["https://127.0.0.1", "https://10.0.0.5", "https://192.168.1.1", "https://172.16.0.1", "https://169.254.169.254", "https://169.254.169.254/latest/meta-data", "https://[::1]", "https://[fe80::1]", "https://[fc00::1]", "https://[::ffff:127.0.0.1]", "https://100.100.100.200", "https://2130706433", "https://0x7f000001"]) {
            expect(() => assertSafeOdooUrl(u), u).toThrow(/E_ODOO_SSRF_BLOCKED/);
        }
    });
    it("blocks internal hostnames", () => {
        for (const u of ["https://localhost", "https://metadata.google.internal", "https://foo.internal", "https://x.local", "https://kubernetes.default.svc", "https://metadata", "https://host.cluster.local"]) {
            expect(() => assertSafeOdooUrl(u)).toThrow(/E_ODOO_SSRF_BLOCKED/);
        }
    });
    it("blocks embedded credentials", () => {
        expect(() => assertSafeOdooUrl("https://user:pass@odoo.example.com")).toThrow(/E_ODOO_SSRF_BLOCKED/);
    });
    it("rejects invalid URLs", () => { expect(() => assertSafeOdooUrl("not a url")).toThrow(/E_ODOO_SSRF_BLOCKED/); });
    it("explicit opt-in allows private networks + http (self-hosted)", () => {
        expect(() => assertSafeOdooUrl("http://192.168.1.50:8069", allowPrivate)).not.toThrow();
        expect(() => assertSafeOdooUrl("http://localhost:8069", allowPrivate)).not.toThrow();
        expect(() => assertSafeOdooUrl("http://127.0.0.1:8069", allowPrivate)).not.toThrow();
    });
    it("allows a public https Odoo host", () => { expect(() => assertSafeOdooUrl("https://myodoo.odoo.com")).not.toThrow(); });
});
describe("resolveAndAssertSafe (DNS)", () => {
    const resolverReturning = (addrs) => async () => addrs;
    it("rejects if ANY resolved address is private (DNS-rebinding safe)", async () => {
        await expect(resolveAndAssertSafe("https://evil.example.com", {}, resolverReturning([{ address: "1.1.1.1", family: 4 }, { address: "127.0.0.1", family: 4 }]))).rejects.toMatchObject({ code: "E_ODOO_SSRF_BLOCKED" });
    });
    it("rejects if resolved address is link-local/metadata", async () => {
        await expect(resolveAndAssertSafe("https://evil.example.com", {}, resolverReturning([{ address: "169.254.169.254", family: 4 }]))).rejects.toMatchObject({ code: "E_ODOO_SSRF_BLOCKED" });
    });
    it("rejects empty DNS answer", async () => {
        await expect(resolveAndAssertSafe("https://x.example.com", {}, resolverReturning([]))).rejects.toMatchObject({ code: "E_ODOO_SSRF_BLOCKED" });
    });
    it("rejects DNS failure", async () => {
        await expect(resolveAndAssertSafe("https://nonexistent.invalid", {}, async () => { throw new Error("ENOTFOUND"); })).rejects.toMatchObject({ code: "E_ODOO_SSRF_BLOCKED" });
    });
    it("allows when all resolved addresses are public", async () => {
        await expect(resolveAndAssertSafe("https://odoo.example.com", {}, resolverReturning([{ address: "93.184.216.34", family: 4 }]))).resolves.toBeTruthy();
    });
    it("skips DNS check when private networks explicitly allowed", async () => {
        const resolver = async () => { throw new Error("should not resolve"); };
        await expect(resolveAndAssertSafe("http://192.168.1.1:8069", allowPrivate, resolver)).resolves.toBeTruthy();
    });
});
describe("ssrfPolicyFromEnv", () => {
    it("reads explicit opt-ins", () => {
        const p = ssrfPolicyFromEnv({ ODOO_ALLOW_PRIVATE_NETWORKS: "1", ODOO_ALLOW_INSECURE_HTTP: "true", ODOO_SSRF_ALLOWED_HOSTS: "odoo.internal, x" });
        expect(p.allowPrivateNetworks).toBe(true);
        expect(p.allowInsecureHttp).toBe(true);
        expect(p.allowedHosts).toEqual(["odoo.internal", "x"]);
    });
    it("secure by default", () => {
        const p = ssrfPolicyFromEnv({});
        expect(p.allowPrivateNetworks).toBe(false);
        expect(p.allowInsecureHttp).toBe(false);
    });
});
//# sourceMappingURL=ssrf.test.js.map