export type OdooMajorVersion = 16 | 17 | 18 | 19 | 20 | 21 | 22;
export type OdooAdapter = "json2" | "jsonrpc" | "xmlrpc";
export type OdooEdition = "community" | "enterprise" | "unknown";

export interface OdooServerVersion {
  server_version: string;
  server_version_info: Array<number | string>;
  server_serie: string;
  protocol_version: number;
}

export interface OdooVersionInfo {
  version: string;
  version_info: Array<number | string>;
  major: OdooMajorVersion | null;
  raw: unknown;
}

export type OdooDomain = Array<[string, string, unknown] | "&" | "|" | "!">;

export interface OdooSearchReadOptions {
  domain?: OdooDomain;
  fields?: string[];
  offset?: number;
  limit?: number;
  order?: string;
  context?: Record<string, unknown>;
}

export type OdooScalar = string | number | boolean | null;
export type OdooValue = OdooScalar | OdooValue[] | { [k: string]: OdooValue };
export type OdooRecord = Record<string, OdooValue>;
export type OdooKwargs = Record<string, unknown>;

export interface OdooCredentials {
  url: string;
  db: string;
  username: string;
  apiKey: string;
}

export interface OdooCapabilities {
  version: string;
  major: OdooMajorVersion | null;
  edition: OdooEdition;
  adapter: OdooAdapter;
  externalApiAvailable: boolean;
  notes: string[];
  /** §22.6 Enterprise feature gating. */
  enterprise?: boolean;
  /** installed Odoo modules (names). */
  modules?: string[];
  /** multi-company install. */
  multiCompany?: boolean;
  /** warehouse names (module 'stock'). */
  warehouses?: string[];
  /** active currency names. */
  currencies?: string[];
  /** hosting detection (§C6): online | odoo.sh | self-hosted | unknown. */
  hosting?: OdooHosting;
}

export type OdooHosting = "online" | "odoo.sh" | "self-hosted" | "unknown";

export class OdooError extends Error {
  readonly code: string;
  readonly httpStatus: number | null;
  override readonly cause?: unknown;
  constructor(code: string, message: string, opts?: { httpStatus?: number | null; cause?: unknown }) {
    super(message);
    this.name = "OdooError";
    this.code = code;
    this.httpStatus = opts?.httpStatus ?? null;
    if (opts?.cause !== undefined) this.cause = opts.cause;
  }
}
