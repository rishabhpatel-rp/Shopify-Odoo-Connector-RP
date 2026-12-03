import { type SsrfPolicy } from "./ssrf.js";
export interface HttpJsonOptions {
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
    method?: string;
    /** Phase 11 SSRF policy; `false` disables (tests only). Default: env-derived secure policy. */
    ssrf?: SsrfPolicy | false;
}
/** SSRF-safe fetch: validate URL (scheme/host/DNS/IP) then fetch with no redirects. */
export declare function safeFetch(url: string, init?: RequestInit, ssrf?: SsrfPolicy | false): Promise<Response>;
export declare function httpJson(url: string, opts?: HttpJsonOptions): Promise<{
    status: number;
    body: unknown;
}>;
//# sourceMappingURL=http.d.ts.map