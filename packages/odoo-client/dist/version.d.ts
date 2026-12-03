import type { OdooMajorVersion, OdooVersionInfo } from "./types.js";
export declare function majorFromVersionString(version: string): OdooMajorVersion | null;
export declare function normalizeWebVersion(raw: unknown): OdooVersionInfo;
export declare function normalizeRpcVersion(raw: unknown): OdooVersionInfo;
export declare function fetchWebVersion(baseUrl: string): Promise<OdooVersionInfo | null>;
export declare function joinUrl(base: string, path: string): string;
//# sourceMappingURL=version.d.ts.map