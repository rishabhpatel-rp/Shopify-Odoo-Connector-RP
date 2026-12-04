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
export { classifyOdooError, isRetryable, backoffMs, withRetry } from "./retry.js";
export type { OdooErrorClass, RetryOptions } from "./retry.js";
export { hasEnterprise, requiresEnterprise, assertEnterprise, detectCapabilities } from "./capabilities.js";
export { diagnoseOdooError } from "./diagnostics.js";
export type { OdooDiagnostic } from "./diagnostics.js";
export type { OdooHosting } from "./types.js";
export { encryptOdooCredentials, decryptOdooCredentials, rotateOdooApiKeyEnvelope } from "./secure-storage.js";
// Phase 11 SSRF protection
export { assertSafeOdooUrl, resolveAndAssertSafe, isBlockedIp, ssrfPolicyFromEnv, DEFAULT_SSRF_POLICY } from "./ssrf.js";
export type { SsrfPolicy, DnsResolver } from "./ssrf.js";
// Phase 9 §6.4 companion-module bridge secret
export { generateBridgeSecret, encryptBridgeSecret, decryptBridgeSecret, rotateBridgeSecretEnvelope } from "./secure-storage.js";
export type { StoredOdooConnection } from "./secure-storage.js";
export { majorFromVersionString, normalizeRpcVersion, normalizeWebVersion, fetchWebVersion } from "./version.js";
export { redact, redactString, redactValue } from "./redact.js";
export { buildMethodCall, parseXmlRpcResponse, encodeValue, escapeXml } from "./xmlrpc-codec.js";
