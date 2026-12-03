/**
 * Phase 11 — SSRF protection for operator-supplied Odoo URLs.
 * Require HTTPS; resolve DNS; block private / loopback / link-local / CGNAT / metadata / multicast /
 * reserved ranges (IPv4 + IPv6 + IPv4-mapped + NAT64); no redirects (callers set redirect:error);
 * timeouts + size limits applied by transports. Explicit operator opt-ins for self-hosted LAN Odoo.
 */
export interface SsrfPolicy {
    /** allow http:// (non-TLS). Default false. NEVER for production. */
    allowInsecureHttp?: boolean;
    /** allow private/loopback/link-local/metadata ranges. Default false. Explicit opt-in for self-hosted. */
    allowPrivateNetworks?: boolean;
    /** extra hostnames to allow (still IP-checked after DNS). */
    allowedHosts?: string[];
    /** max response bytes (transports enforce). */
    maxResponseBytes?: number;
    /** request timeout ms (transports enforce). */
    timeoutMs?: number;
}
export declare const DEFAULT_SSRF_POLICY: Required<Pick<SsrfPolicy, "allowInsecureHttp" | "allowPrivateNetworks">> & SsrfPolicy;
export declare function ssrfPolicyFromEnv(env?: NodeJS.ProcessEnv): SsrfPolicy;
export declare function isBlockedIp(ipRaw: string): boolean;
/** synchronous checks (scheme + literal-IP + hostname); does NOT do DNS. */
export declare function assertSafeOdooUrl(url: string, policy?: SsrfPolicy): URL;
export type DnsResolver = (host: string) => Promise<Array<{
    address: string;
    family: number;
}>>;
/** full check incl DNS resolution; rejects if ANY resolved address is blocked. */
export declare function resolveAndAssertSafe(url: string, policy?: SsrfPolicy, resolver?: DnsResolver): Promise<URL>;
//# sourceMappingURL=ssrf.d.ts.map