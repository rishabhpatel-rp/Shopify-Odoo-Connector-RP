import type { OdooAdapter, OdooCredentials, OdooKwargs, OdooRecord, OdooSearchReadOptions, OdooVersionInfo } from "./types.js";
import type { OdooTransport } from "./transport.js";
export declare class JsonRpcTransport implements OdooTransport {
    readonly adapter: OdooAdapter;
    readonly credentials: OdooCredentials;
    private uid;
    constructor(credentials: OdooCredentials);
    private rpcUrl;
    call<T = unknown>(service: "common" | "object" | "db", method: string, args: unknown[]): Promise<T>;
    serverVersion(): Promise<OdooVersionInfo>;
    authenticate(): Promise<number>;
    private ensureUid;
    executeKw(model: string, method: string, args: unknown[], kwargs?: OdooKwargs): Promise<unknown>;
    callMethod(model: string, method: string, args: unknown[], kwargs?: OdooKwargs): Promise<unknown>;
    searchRead(model: string, options?: OdooSearchReadOptions): Promise<OdooRecord[]>;
    read(model: string, ids: number[], fields?: string[], kwargs?: OdooKwargs): Promise<OdooRecord[]>;
    search(model: string, domain?: OdooSearchReadOptions["domain"], kwargs?: OdooKwargs): Promise<number[]>;
    searchCount(model: string, domain?: OdooSearchReadOptions["domain"], kwargs?: OdooKwargs): Promise<number>;
    create(model: string, values: OdooKwargs | OdooKwargs[], kwargs?: OdooKwargs): Promise<number | number[]>;
    write(model: string, ids: number[], values: OdooKwargs, kwargs?: OdooKwargs): Promise<boolean>;
    unlink(model: string, ids: number[], kwargs?: OdooKwargs): Promise<boolean>;
    fieldsGet(model: string, kwargs?: OdooKwargs): Promise<OdooRecord>;
}
//# sourceMappingURL=json-rpc-transport.d.ts.map