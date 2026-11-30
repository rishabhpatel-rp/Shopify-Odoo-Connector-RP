export { OdooError } from "./types.js";
export type {
  OdooAdapter,
  OdooCapabilities,
  OdooCredentials,
  OdooDomain,
  OdooEdition,
  OdooKwargs,
  OdooMajorVersion,
  OdooRecord,
  OdooScalar,
  OdooSearchReadOptions,
  OdooServerVersion,
  OdooValue,
  OdooVersionInfo,
} from "./types.js";
export type { OdooTransport } from "./transport.js";
export { JsonRpcTransport } from "./json-rpc-transport.js";
export { Json2Transport } from "./json2-transport.js";
export { XmlRpcTransport } from "./xml-rpc-transport.js";
export { chooseAdapter, connect, makeTransport, detectEdition } from "./detect.js";
export { majorFromVersionString, normalizeRpcVersion, normalizeWebVersion, fetchWebVersion } from "./version.js";
export { redact, redactString, redactValue } from "./redact.js";
export { buildMethodCall, parseXmlRpcResponse, encodeValue, escapeXml } from "./xmlrpc-codec.js";
