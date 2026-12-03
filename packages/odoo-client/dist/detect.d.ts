import type { OdooTransport } from "./transport.js";
import type { OdooAdapter, OdooCapabilities, OdooCredentials, OdooEdition } from "./types.js";
export declare function chooseAdapter(major: number | null, preferred?: OdooAdapter): OdooAdapter;
export declare function makeTransport(credentials: OdooCredentials, adapter: OdooAdapter): OdooTransport;
export declare function connect(credentials: OdooCredentials, preferredAdapter?: OdooAdapter): Promise<{
    transport: OdooTransport;
    capabilities: OdooCapabilities;
}>;
export declare function detectEdition(version: {
    raw?: unknown;
    version?: string;
}): OdooEdition;
//# sourceMappingURL=detect.d.ts.map