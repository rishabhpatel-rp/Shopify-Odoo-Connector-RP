import type { OdooAdapter, OdooCredentials, OdooKwargs, OdooRecord, OdooSearchReadOptions, OdooVersionInfo } from "./types.js";
import type { OdooTransport } from "./transport.js";
export declare class XmlRpcTransport implements OdooTransport {
    readonly adapter: OdooAdapter;
    readonly credentials: OdooCredentials;
    private uid;
    constructor(credentials: OdooCredentials);
    callRpc(service: "common" | "object", method: string, params: unknown[]): Promise<unknown>;
    private callRpcOnce;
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
//# sourceMappingURL=xml-rpc-transport.d.ts.map