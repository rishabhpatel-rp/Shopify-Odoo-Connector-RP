import type { OdooCredentials } from "./types.js";
/** Envelope-encrypted Odoo connection secret (apiKey). url/db/username not secret. */
export interface StoredOdooConnection {
    shopId: string;
    url: string;
    db: string;
    username: string;
    /** AES-256-GCM envelope ciphertext of apiKey. */
    apiKeyEnc: string;
    kid?: string;
}
/** Encrypt apiKey for storage. Never persist plaintext key. */
export declare function encryptOdooCredentials(creds: OdooCredentials & {
    shopId: string;
}, env?: NodeJS.ProcessEnv): StoredOdooConnection;
/** Decrypt apiKey in-memory for a single call. Do not log. */
export declare function decryptOdooCredentials(stored: StoredOdooConnection, env?: NodeJS.ProcessEnv): OdooCredentials & {
    shopId: string;
};
/** Rotation: re-wrap ciphertext with the active key (Phase-1 crypto rotation). */
export declare function rotateOdooApiKeyEnvelope(apiKeyEnc: string, env?: NodeJS.ProcessEnv): string;
/** Generate a fresh bridge secret (operator sets same value in Odoo `shopify_connector_bridge.bridge_secret`). */
export declare function generateBridgeSecret(): string;
/** Encrypt a bridge secret for storage in `OdooConnection.bridgeSecretEnc`. */
export declare function encryptBridgeSecret(secret: string, env?: NodeJS.ProcessEnv): string;
/** Decrypt bridge secret in-memory for one verification. Do not log. */
export declare function decryptBridgeSecret(bridgeSecretEnc: string, env?: NodeJS.ProcessEnv): string;
/** Rotation: re-wrap bridge-secret ciphertext with active key. */
export declare function rotateBridgeSecretEnvelope(bridgeSecretEnc: string, env?: NodeJS.ProcessEnv): string;
//# sourceMappingURL=secure-storage.d.ts.map