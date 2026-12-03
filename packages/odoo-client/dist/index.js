export { OdooError } from "./types.js";
export { JsonRpcTransport } from "./json-rpc-transport.js";
export { Json2Transport } from "./json2-transport.js";
export { XmlRpcTransport } from "./xml-rpc-transport.js";
export { chooseAdapter, connect, makeTransport, detectEdition } from "./detect.js";
export { classifyOdooError, isRetryable, backoffMs, withRetry } from "./retry.js";
export { hasEnterprise, requiresEnterprise, assertEnterprise, detectCapabilities } from "./capabilities.js";
export { diagnoseOdooError } from "./diagnostics.js";
export { encryptOdooCredentials, decryptOdooCredentials, rotateOdooApiKeyEnvelope } from "./secure-storage.js";
// Phase 11 SSRF protection
export { assertSafeOdooUrl, resolveAndAssertSafe, isBlockedIp, ssrfPolicyFromEnv, DEFAULT_SSRF_POLICY } from "./ssrf.js";
// Phase 9 §6.4 companion-module bridge secret
export { generateBridgeSecret, encryptBridgeSecret, decryptBridgeSecret, rotateBridgeSecretEnvelope } from "./secure-storage.js";
export { majorFromVersionString, normalizeRpcVersion, normalizeWebVersion, fetchWebVersion } from "./version.js";
export { redact, redactString, redactValue } from "./redact.js";
export { buildMethodCall, parseXmlRpcResponse, encodeValue, escapeXml } from "./xmlrpc-codec.js";
//# sourceMappingURL=index.js.map