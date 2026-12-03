import type { OdooCapabilities, OdooTransport } from "./index.js";
/** §22.6 Odoo Enterprise vs Community. */
export declare function hasEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">): boolean;
/**
 * §22.6 capability-check helper named in plan. Returns true when an Enterprise-only
 * feature cannot run on this install (i.e. Enterprise required but not satisfied).
 */
export declare function requiresEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">): boolean;
/** Throws E_ODOO_EDITION when an Enterprise-only feature is used on a non-Enterprise install. */
export declare function assertEnterprise(cap: Pick<OdooCapabilities, "enterprise" | "edition">, feature: string): void;
/** Best-effort capability detection (§6.3, §22.6). Never throws; degrades with notes. */
export declare function detectCapabilities(transport: OdooTransport, base: Pick<OdooCapabilities, "version" | "major" | "edition" | "adapter">): Promise<OdooCapabilities>;
//# sourceMappingURL=capabilities.d.ts.map