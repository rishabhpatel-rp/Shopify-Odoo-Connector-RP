import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { OdooError } from "./types.js";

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

export const DEFAULT_SSRF_POLICY: Required<Pick<SsrfPolicy, "allowInsecureHttp" | "allowPrivateNetworks">> & SsrfPolicy = {
  allowInsecureHttp: false,
  allowPrivateNetworks: false,
};

const BLOCKED_HOSTNAMES = new Set([
  "localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback",
  "metadata", "metadata.google.internal", "metadata.goog", "instance-data",
  "kubernetes", "kubernetes.default", "kubernetes.default.svc",
]);
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost", ".svc", ".svc.cluster.local", ".cluster.local", ".lan", ".home", ".intranet"];
const BLOCKED_IPS = new Set(["169.254.169.254", "100.100.100.200", "192.0.0.192", "fd00:ec2::254", "::ffff:169.254.169.254"]);

function envBool(v: string | undefined): boolean {
  return v === "1" || v?.toLowerCase() === "true" || v?.toLowerCase() === "yes";
}

export function ssrfPolicyFromEnv(env: NodeJS.ProcessEnv = process.env): SsrfPolicy {
  return {
    allowInsecureHttp: envBool(env["ODOO_ALLOW_INSECURE_HTTP"]),
    allowPrivateNetworks: envBool(env["ODOO_ALLOW_PRIVATE_NETWORKS"]),
    allowedHosts: (env["ODOO_SSRF_ALLOWED_HOSTS"] ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  };
}

// ---- IP classification ----
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const v = Number(p);
    if (v < 0 || v > 255) return null;
    n = (n << 8) | v;
  }
  return n >>> 0;
}

function inCidr4(ip: string, base: string, bits: number): boolean {
  const a = ipv4ToInt(ip); const b = ipv4ToInt(base);
  if (a === null || b === null) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

const IPV4_BLOCKED_CIDRS: Array<[string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4], ["255.255.255.255", 32],
];

function normalizeIpv6(ip: string): string {
  return ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0]!; // strip brackets + zone id
}

/** extract embedded IPv4 from ::ffff:a.b.c.d / ::a.b.c.d / 64:ff9b::a.b.c.d */
function embeddedIpv4(ip6: string): string | null {
  const s = normalizeIpv6(ip6);
  // IPv4-mapped / compatible
  const m1 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (m1) return m1[1]!;
  const m2 = /^::(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (m2) return m2[1]!;
  const m3 = /^::ffff:0:(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (m3) return m3[1]!;
  const m4 = /^64:ff9b::(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (m4) return m4[1]!;
  // hex-form IPv4-mapped (Node URL normalizes ::ffff:a.b.c.d → ::ffff:XXXX:XXXX)
  const m5 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
  if (m5) {
    const hi = parseInt(m5[1]!, 16); const lo = parseInt(m5[2]!, 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

export function isBlockedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim();
  if (ip === "") return true;
  if (BLOCKED_IPS.has(ip.toLowerCase())) return true;

  if (isIP(ip) === 4) {
    for (const [base, bits] of IPV4_BLOCKED_CIDRS) if (inCidr4(ip, base, bits)) return true;
    return false;
  }

  const v6 = normalizeIpv6(ip);
  if (isIP(v6) === 6) {
    const emb = embeddedIpv4(v6);
    if (emb) { for (const [base, bits] of IPV4_BLOCKED_CIDRS) if (inCidr4(emb, base, bits)) return true; return false; }
    if (v6 === "::1" || v6 === "::") return true; // loopback / unspecified
    if (v6.startsWith("fe80:") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb")) return true; // link-local fe80::/10
    if (/^f[cd]/.test(v6)) return true; // fc00::/7 ULA
    if (v6.startsWith("ff")) return true; // multicast ff00::/8
    if (v6.startsWith("2001:db8:")) return true; // documentation
    if (v6.startsWith("64:ff9b:")) return true; // NAT64 (embedded checked above; conservative)
    if (v6.startsWith("100::")) return true; // discard-only 100::/64
    return false;
  }
  return true; // unknown → block (fail closed)
}

// ---- URL checks ----
function hostnameBlocked(host: string, policy: SsrfPolicy): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (policy.allowedHosts?.includes(h)) return false;
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  if (BLOCKED_HOST_SUFFIXES.some((suf) => h.endsWith(suf))) return true;
  // numeric host forms (decimal/octal/hex IPv4, bracketed v6) — `isIP` won't catch decimal-int hosts
  if (/^\d+$/.test(h)) return true; // e.g. http://2130706433 (=127.0.0.1)
  if (/^0x[0-9a-f]+$/i.test(h)) return true; // hex IPv4
  return false;
}

/** synchronous checks (scheme + literal-IP + hostname); does NOT do DNS. */
export function assertSafeOdooUrl(url: string, policy: SsrfPolicy = ssrfPolicyFromEnv()): URL {
  let u: URL;
  try { u = new URL(url); } catch { throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Invalid Odoo URL`, { cause: undefined }); }
  const allowPrivate = policy.allowPrivateNetworks ?? false;
  const allowHttp = policy.allowInsecureHttp ?? false;

  if (u.protocol !== "https:" && u.protocol !== "http:") throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked URL scheme ${u.protocol}`);
  if (u.protocol === "http:" && !allowHttp) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: HTTPS required for Odoo URL`);
  // reject embedded credentials
  if (u.username || u.password) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Credentials in URL are not allowed`);
  // reject non-standard ports? Odoo often uses 8069; allow. Only require host present.
  const host = u.hostname;
  if (!host) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Missing host`);

  if (!allowPrivate) {
    if (hostnameBlocked(host, policy)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked hostname`);
    // literal IP host
    const ipCandidate = host.replace(/^\[|\]$/g, "");
    if (isIP(ipCandidate) !== 0 && isBlockedIp(ipCandidate)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked IP literal`);
  }
  return u;
}

export type DnsResolver = (host: string) => Promise<Array<{ address: string; family: number }>>;

const defaultResolver: DnsResolver = async (host) => {
  const res = await lookup(host, { all: true });
  return res.map((r) => ({ address: r.address, family: r.family }));
};

/** full check incl DNS resolution; rejects if ANY resolved address is blocked. */
export async function resolveAndAssertSafe(url: string, policy: SsrfPolicy = ssrfPolicyFromEnv(), resolver: DnsResolver = defaultResolver): Promise<URL> {
  const u = assertSafeOdooUrl(url, policy);
  const allowPrivate = policy.allowPrivateNetworks ?? false;
  if (allowPrivate) return u;

  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) {
    if (isBlockedIp(host)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked IP literal`);
    return u;
  }
  let addrs: Array<{ address: string; family: number }>;
  try { addrs = await resolver(host); } catch (err) {
    throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: DNS resolution failed`, { cause: err });
  }
  if (!addrs || addrs.length === 0) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: DNS resolution returned no addresses`);
  for (const a of addrs) {
    if (isBlockedIp(a.address)) throw new OdooError("E_ODOO_SSRF_BLOCKED", `E_ODOO_SSRF_BLOCKED: Blocked resolved address`);
  }
  return u;
}
